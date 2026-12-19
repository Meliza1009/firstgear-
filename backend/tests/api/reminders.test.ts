import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';
import { clock } from '../../src/clock.js';
import { pool } from '../../src/db/pool.js';
import { runReminders } from '../../src/modules/notifications/reminders.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

it('A22 sends once per event, removes stale unread reminders and follows the new Pune date', async () => {
  const { office, learners: [learner], cars: [car] } = await operationsFixture();
  const original = '2026-12-22T07:00:00+05:30';
  const moved = '2026-12-23T08:15:00+05:30';
  const { body: lesson } = await bookLesson(learner.auth, learner.enrolmentId, original).expect(201);
  const { rows: [paper] } = await pool.query(
    `INSERT INTO vehicle_papers(vehicle_id,title,expires_on) VALUES ($1,'Insurance','2027-01-04') RETURNING id`,
    [car.id],
  );
  await pool.query("UPDATE vehicles SET next_service_due_on='2026-12-21' WHERE id=$1", [car.id]);
  const { rows: [licence] } = await pool.query(
    `INSERT INTO learner_licences(learner_id,vehicle_type,issued_on) VALUES ($1,'car','2026-07-20') RETURNING id`,
    [learner.id],
  );
  const reminders = async (user: number) => (await pool.query<{ key: string }>(
    `SELECT dedupe_key AS key FROM notifications WHERE user_id=$1 AND dedupe_key IS NOT NULL ORDER BY dedupe_key`,
    [user],
  )).rows.map((row: { key: string }) => row.key);

  await Promise.all([runReminders(), runReminders()]);
  expect(await reminders(office.id)).toEqual([
    `licence:${licence.id}`, `paper:${paper.id}:2027-01-04`, `service:${car.id}:2026-12-21`,
  ]);
  expect(await reminders(learner.userId)).toEqual([`lesson:${lesson.id}:${original}`, `licence:${licence.id}`]);
  await api().post(`/api/lessons/${lesson.id}/move`).set('Authorization', learner.auth).send({ startsAt: moved }).expect(200);
  expect(await reminders(learner.userId)).toEqual([`licence:${licence.id}`]);
  await runReminders();
  expect(await reminders(learner.userId)).toEqual([`licence:${licence.id}`]);

  clock.setTestNow(new Date('2026-12-22T00:01:00+05:30'));
  await runReminders();
  await runReminders();
  expect(await reminders(learner.userId)).toEqual([`lesson:${lesson.id}:${moved}`, `licence:${licence.id}`]);
  expect((await pool.query("SELECT FROM notifications WHERE email_status <> 'not_sent'")).rowCount).toBe(0);
  await api().post(`/api/lessons/${lesson.id}/cancel`).set('Authorization', learner.auth).expect(200);
  expect(await reminders(learner.userId)).toEqual([`licence:${licence.id}`]);
});
