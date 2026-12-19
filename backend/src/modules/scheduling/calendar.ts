import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { pool } from '../../db/pool.js';
import { forbidden } from '../../lib/errors.js';
import { addDays, instantFromIst } from '../../lib/time.js';
import type { AuthUser } from '../../middleware/auth.js';
import { puneTimestamp } from './resources.js';
import type { listQuery } from './schemas.js';

const lessonSelect = `
  SELECT l.id,l.kind,l.status,l.learner_id AS "learnerId",s.full_name AS "learnerName",
    l.enrolment_id AS "enrolmentId", l.instructor_id AS "instructorId",u.full_name AS "instructorName",
    l.vehicle_id AS "vehicleId",v.label AS "vehicleLabel",l.starts_at AS "startsAt",l.ends_at AS "endsAt",
    l.pickup,l.pickup_address AS "pickupAddress",l.needs_reschedule AS "needsReschedule"
  FROM lessons l JOIN learners s ON s.id=l.learner_id JOIN instructors i ON i.id=l.instructor_id
  JOIN users u ON u.id=i.user_id JOIN vehicles v ON v.id=l.vehicle_id`;

function timestamps(row: Record<string, unknown>) {
  return { ...row, startsAt: puneTimestamp(row.startsAt as Date),
    endsAt: row.endsAt ? puneTimestamp(row.endsAt as Date) : null };
}

export async function getLesson(client: PoolClient, id: number) {
  const { rows } = await client.query(lessonSelect + ' WHERE l.id=$1', [id]);
  return timestamps(rows[0]);
}

export async function lessons(actor: AuthUser, filter: z.infer<typeof listQuery>) {
  let { learnerId, instructorId } = filter;
  if (actor.role === 'learner') {
    if (!actor.learnerId || (learnerId && learnerId !== actor.learnerId)) throw forbidden();
    learnerId = actor.learnerId;
  }
  if (actor.role === 'instructor') {
    if (!actor.instructorId || (instructorId && instructorId !== actor.instructorId)) throw forbidden();
    instructorId = actor.instructorId;
  }
  const { rows } = await pool.query(lessonSelect + `
    WHERE ($1::int IS NULL OR l.learner_id=$1) AND ($2::int IS NULL OR l.instructor_id=$2)
      AND ($3::timestamptz IS NULL OR l.starts_at >= $3) AND ($4::timestamptz IS NULL OR l.starts_at < $4)
    ORDER BY l.starts_at,l.id`,
    [learnerId, instructorId, filter.from && instantFromIst(filter.from, 0),
      filter.to && instantFromIst(addDays(filter.to, 1), 0)]);
  return rows.map(timestamps);
}

const testSelect = `
  SELECT t.id,t.starts_at AS "startsAt",t.ends_at AS "endsAt",t.learner_id AS "learnerId",
    s.full_name AS "learnerName",s.phone AS "learnerPhone",t.vehicle_id AS "vehicleId",
    v.label AS "vehicleLabel",t.enrolment_id AS "enrolmentId",t.outcome,t.needs_reschedule AS "needsReschedule"
  FROM driving_tests t JOIN learners s ON s.id=t.learner_id LEFT JOIN vehicles v ON v.id=t.vehicle_id`;

export async function calendar(date: string) {
  const range = [instantFromIst(date, 0), instantFromIst(addDays(date, 1), 0)];
  const items = async (sql: string) => (await pool.query(sql, range)).rows.map(timestamps);
  return {
    lessons: await items(lessonSelect + ' WHERE l.starts_at < $2 AND l.ends_at > $1 ORDER BY l.starts_at'),
    tests: await items(testSelect + ' WHERE t.starts_at < $2 AND t.ends_at > $1 ORDER BY t.starts_at'),
    absences: await items(`SELECT id,instructor_id AS "instructorId",reason,starts_at AS "startsAt",ends_at AS "endsAt"
      FROM instructor_absences WHERE starts_at < $2 AND ends_at > $1 ORDER BY starts_at`),
    unavailability: await items(`SELECT id,vehicle_id AS "vehicleId",kind,note,starts_at AS "startsAt",ends_at AS "endsAt"
      FROM vehicle_unavailability WHERE starts_at < $2 AND (ends_at IS NULL OR ends_at > $1) ORDER BY starts_at`),
  };
}

export async function rescheduleQueue() {
  const { rows: booked } = await pool.query(`
    SELECT b.*,s.phone AS "learnerPhone" FROM (${lessonSelect} WHERE l.needs_reschedule AND l.status='booked') b
    JOIN learners s ON s.id=b."learnerId" ORDER BY b."startsAt"`);
  const { rows: tests } = await pool.query(testSelect + " WHERE t.needs_reschedule AND t.outcome='scheduled' ORDER BY t.starts_at");
  return { lessons: booked.map(timestamps), tests: tests.map(timestamps) };
}
