import type { PoolClient } from 'pg';
import { clock } from '../../clock.js';
import { config } from '../../config.js';
import { pool, withTransaction } from '../../db/pool.js';
import { sendReminderEmail, type ReminderEmail } from '../../lib/mailer.js';
import { notify } from '../../lib/notify.js';
import { addDays, instantFromIst, isoIst, istDate } from '../../lib/time.js';

async function lessonReminders(client: PoolClient, today: string) {
  // Share the lesson lock with moves and cancellations so their reminder
  // cleanup cannot finish before a stale reminder is inserted.
  const { rows } = await client.query(
    `SELECT l.id, l.starts_at, u.id AS user_id
       FROM lessons l JOIN learners s ON s.id=l.learner_id JOIN users u ON u.id=s.user_id
      WHERE l.status='booked' AND NOT l.needs_reschedule AND u.is_active
        AND l.starts_at >= $1 AND l.starts_at < $2
      ORDER BY l.id FOR UPDATE OF l`,
    [instantFromIst(addDays(today, 1), 0), instantFromIst(addDays(today, 2), 0)],
  );
  const mail: { id: number; lessonId: number; startsAt: Date }[] = [];
  for (const lesson of rows) {
    const start = isoIst(lesson.starts_at);
    const title = 'Driving lesson tomorrow';
    const body = `Your lesson is on ${start.slice(0, 10)} at ${start.slice(11, 16)} IST.`;
    const userId = lesson.user_id;
    const dedupeKey = `lesson:${lesson.id}:${start}`;
    // notify returns void. Under the lesson lock, only queue mail for a
    // newly inserted notice. Use its exact ID in case the lesson moves again.
    const lookup = () => client.query<{ id: number }>(
      'SELECT id FROM notifications WHERE user_id=$1 AND dedupe_key=$2', [userId, dedupeKey],
    );
    if (config.smtp.host && (await lookup()).rowCount) continue;
    await notify(client, { userId, kind: 'lesson_reminder', title, body, dedupeKey });
    if (config.smtp.host) {
      const { rows: [notice] } = await lookup();
      if (notice) mail.push({ id: notice.id, lessonId: lesson.id, startsAt: lesson.starts_at });
    }
  }
  return mail;
}

async function dueReminders(client: PoolClient, today: string) {
  const { rows: [days] } = await client.query(
    `SELECT COALESCE((SELECT value::int FROM settings WHERE key='vehicle_reminder_days'), 14) AS vehicle,
            COALESCE((SELECT value::int FROM settings WHERE key='licence_reminder_days'), 30) AS licence`,
  );
  const { rows: staff } = await client.query<{ id: number }>(
    "SELECT id FROM users WHERE is_active AND role IN ('office','owner') ORDER BY id",
  );
  const { rows: vehicles } = await client.query(
    `SELECT 'paper' AS kind,p.id,v.label,p.title,p.expires_on AS due
       FROM vehicle_papers p JOIN vehicles v ON v.id=p.vehicle_id WHERE p.expires_on BETWEEN $1 AND $2
     UNION ALL
     SELECT 'service',v.id,v.label,'Service',v.next_service_due_on FROM vehicles v
      WHERE v.next_service_due_on BETWEEN $1 AND $2 ORDER BY kind,id`,
    [today, addDays(today, days.vehicle)],
  );
  for (const row of vehicles) {
    for (const user of staff) {
      await notify(client, {
        userId: user.id, kind: `${row.kind}_reminder`, title: `${row.label} · ${row.title}`,
        body: row.kind === 'paper' ? `${row.title} expires on ${row.due}.` : `Service is due on ${row.due}.`,
        dedupeKey: `${row.kind}:${row.id}:${row.due}`,
      });
    }
  }
  const { rows: licences } = await client.query(
    `SELECT ll.id,ll.expires_on,ll.vehicle_type,s.full_name,u.id AS user_id
       FROM learner_licences ll JOIN learners s ON s.id=ll.learner_id
       LEFT JOIN users u ON u.id=s.user_id AND u.is_active
      WHERE ll.expires_on BETWEEN $1 AND $2
        AND NOT EXISTS (SELECT FROM driving_tests t WHERE t.licence_id=ll.id AND t.outcome='passed')
      ORDER BY ll.id`,
    [today, addDays(today, days.licence)],
  );
  for (const row of licences) {
    const recipients = staff.map(user => user.id);
    if (row.user_id) recipients.push(row.user_id);
    for (const userId of recipients) {
      await notify(client, {
        userId, kind: 'licence_reminder', title: 'Learner licence expiring',
        body: `${row.full_name} · ${row.vehicle_type} learner licence expires on ${row.expires_on}.`,
        dedupeKey: `licence:${row.id}`,
      });
    }
  }
}

export async function runReminders(now = clock.now()) {
  const today = istDate(now);
  const mail = await withTransaction(async (client: PoolClient) => {
    const pending = await lessonReminders(client, today);
    await dueReminders(client, today);
    return pending;
  });
  for (const { id, lessonId, startsAt } of mail) {
    // Read notices survive a move or cancellation. Recheck the booking and
    // recipient after commit, just before each queued email is sent.
    const { rows: [message] } = await pool.query<ReminderEmail>(
      `SELECT u.email AS "to", n.title AS subject, n.body AS text
         FROM notifications n JOIN users u ON u.id=n.user_id AND u.is_active
         JOIN learners s ON s.user_id=u.id JOIN lessons l ON l.learner_id=s.id
        WHERE n.id=$1 AND l.id=$2 AND l.starts_at=$3
          AND l.status='booked' AND NOT l.needs_reschedule`,
      [id, lessonId, startsAt],
    );
    if (!message) continue;
    const status = await sendReminderEmail(message);
    await pool.query('UPDATE notifications SET email_status=$2 WHERE id=$1', [id, status]);
  }
}

export function startReminders() {
  let running = false;
  async function tick() {
    if (running) return;
    running = true;
    try {
      await runReminders();
    } catch {
      console.error('Reminder check failed. The next check will run in five minutes.');
    } finally {
      running = false;
    }
  }
  void tick();
  const timer = setInterval(tick, 5 * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}
