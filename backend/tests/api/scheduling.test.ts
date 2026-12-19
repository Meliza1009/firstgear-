import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';
import { clock } from '../../src/clock.js';
import { pool } from '../../src/db/pool.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

const at = (time: string) => `2026-12-21T${time}:00+05:30`;

it('A5 keeps the 15-way rush within available capacity and returns other times', async () => {
  const { cars, instructors, learners } = await operationsFixture({ cars: 4, instructors: 4, learners: 15 });
  await pool.query(
    'INSERT INTO instructor_absences (instructor_id, starts_at, ends_at) VALUES ($1, $2, $3)',
    [instructors[0].id, at('06:00'), at('13:00')],
  );
  await pool.query(
    "INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at) VALUES ($1, 'breakdown', $2)",
    [cars[0].id, at('06:00')],
  );

  const results = await Promise.all(learners.map(learner =>
    bookLesson(learner.auth, learner.enrolmentId, at('07:00'))));
  const successes = results.filter(r => r.status === 201);
  expect(successes.length).toBeGreaterThan(0);
  expect(successes.length).toBeLessThanOrEqual(Math.min(cars.length - 1, instructors.length - 1));
  for (const { status, body } of results) {
    if (status === 201) {
      expect(body.vehicleId).not.toBe(cars[0].id);
      expect(body.instructorId).not.toBe(instructors[0].id);
    } else {
      expect(status).toBe(409);
      expect(body.code).toBe('SLOT_UNAVAILABLE');
      expect(body.details.alternatives).toHaveLength(5);
      expect(body.details.alternatives.every((start: string) => Number.isFinite(Date.parse(start)))).toBe(true);
    }
  }

  const holds = await pool.query(
    `SELECT lesson_id, count(instructor_id)::int AS instructors, count(vehicle_id)::int AS vehicles, count(learner_id)::int AS learners
     FROM reservations GROUP BY lesson_id`,
  );
  expect(holds.rows).toHaveLength(successes.length);
  for (const hold of holds.rows) expect(hold).toMatchObject({ instructors: 1, vehicles: 1, learners: 1 });
  const overlaps = await pool.query(
    `SELECT 1 FROM reservations a JOIN reservations b ON a.id < b.id AND a.during && b.during
     WHERE a.instructor_id = b.instructor_id OR a.vehicle_id = b.vehicle_id OR a.learner_id = b.learner_id`,
  );
  expect(overlaps.rows).toHaveLength(0);
});

it('A6 allows one of two simultaneous requests for the last car', async () => {
  const { learners } = await operationsFixture({ cars: 1 });
  const results = await Promise.all(learners.map(learner =>
    bookLesson(learner.auth, learner.enrolmentId, at('07:00'))));
  expect(results.map(r => r.status).sort()).toEqual([201, 409]);
  expect(results.find(r => r.status === 409)?.body.code).toBe('SLOT_UNAVAILABLE');
  expect((await pool.query('SELECT id FROM lessons')).rows).toHaveLength(1);
  expect((await pool.query('SELECT id FROM reservations')).rows).toHaveLength(3);
});

it('A7 rolls back all three reservations and the lesson when a move fails', async () => {
  const { learners: [a, b] } = await operationsFixture({ cars: 1 });
  const original = await bookLesson(a.auth, a.enrolmentId, at('10:00')).expect(201);
  await bookLesson(b.auth, b.enrolmentId, at('11:00')).expect(201);
  const id = original.body.id;
  const snapshot = async () => (await pool.query(
    `SELECT to_jsonb(l) AS lesson, to_jsonb(r) AS reservation FROM lessons l
     JOIN reservations r ON r.lesson_id = l.id WHERE l.id = $1 ORDER BY r.id`, [id],
  )).rows;
  const before = await snapshot();
  expect(before).toHaveLength(3);
  const failed = await api().post(`/api/lessons/${id}/move`).set('Authorization', a.auth)
    .send({ startsAt: at('11:00') }).expect(409);
  expect(failed.body.code).toBe('SLOT_UNAVAILABLE');
  expect(await snapshot()).toEqual(before);
});

it('A8 counts learner cancellation at 2 h 59 min only, and never school cancellation', async () => {
  const { learners: [learner], office } = await operationsFixture();
  async function reserve(time: string) {
    const result = await bookLesson(learner.auth, learner.enrolmentId, at(time)).expect(201);
    return result.body.id;
  }
  const first = await reserve('10:00');
  const second = await reserve('11:00');
  const third = await reserve('12:00');
  const cancel = (id: number, time: string, auth = learner.auth) => {
    clock.setTestNow(new Date(at(time)));
    return api().post(`/api/lessons/${id}/cancel`).set('Authorization', auth);
  };
  await cancel(first, '07:00').expect(200, { status: 'cancelled', counted: false });
  await cancel(second, '08:01').expect(200, { status: 'cancelled_late', counted: true });
  await cancel(third, '11:59', office.auth).expect(200, { status: 'cancelled', counted: false });
  const counted = await pool.query("SELECT id FROM lessons WHERE status = 'cancelled_late'");
  expect(counted.rows).toEqual([{ id: second }]);
  expect((await pool.query('SELECT id FROM reservations')).rows).toHaveLength(0);
});

it('A9 reduces lessons left on completion and charges one confirmed extra lesson', async () => {
  const { learners: [learner], office } = await operationsFixture({ lessonsPurchased: 1 });
  const booked = await bookLesson(learner.auth, learner.enrolmentId, at('07:00')).expect(201);
  const progress = async () => (await api().get(`/api/learners/${learner.id}/progress`)
    .set('Authorization', learner.auth).expect(200)).body.lessons;
  expect(await progress()).toMatchObject({ counted: 0, left: 1 });
  clock.setTestNow(new Date(at('07:45')));
  const { rows: [skill] } = await pool.query(
    "INSERT INTO skills (name, vehicle_type) VALUES ('Steering', 'car') RETURNING id",
  );
  await api().post(`/api/lessons/${booked.body.id}/complete`).set('Authorization', office.auth)
    .send({ actualMinutes: 45, note: 'Practised steering', ratings: [{ skillId: skill.id, rating: 2 }] })
    .expect(200);
  expect(await progress()).toMatchObject({ counted: 1, left: 0 });

  const refused = await bookLesson(learner.auth, learner.enrolmentId, at('09:00')).expect(409);
  expect(refused.body).toMatchObject({
    code: 'EXTRA_LESSON_NEEDS_CONFIRMATION', details: { pricePaise: 45000 },
  });
  expect((await pool.query('SELECT id FROM invoices')).rows).toHaveLength(0);
  const confirmed = await bookLesson(learner.auth, learner.enrolmentId, at('09:00'), true).expect(201);
  expect(confirmed.body.kind).toBe('extra');
  expect(await progress()).toMatchObject({ entitled: 2, counted: 1, left: 1 });
  const bills = await pool.query(
    `SELECT i.learner_id, sum(l.amount_paise)::int AS total, array_agg(l.category ORDER BY l.category) AS categories
     FROM invoices i LEFT JOIN invoice_lines l ON l.invoice_id = i.id GROUP BY i.id`,
  );
  expect(bills.rows).toEqual([{ learner_id: learner.id, total: 45000, categories: ['extra_lesson', 'gst'] }]);
});

it('uses custom text and object shifts for both availability and booking', async () => {
  const { office, instructors: [morning, evening], learners: [learner] } = await operationsFixture();
  await pool.query('UPDATE instructors SET works_morning = (id = $1), works_evening = (id = $2)',
    [morning.id, evening.id]);
  await pool.query(
    `UPDATE settings SET value = CASE key
       WHEN 'morning_shift' THEN $1::jsonb ELSE $2::jsonb END
     WHERE key IN ('morning_shift', 'evening_shift')`,
    [JSON.stringify('07:00–12:00'), JSON.stringify({ start: '14:00', end: '19:00' })],
  );

  const { body } = await api().get('/api/availability').set('Authorization', office.auth)
    .query({ date: '2026-12-21', vehicleType: 'car' }).expect(200);
  expect(body.slots[0]).toBe(at('07:00'));
  expect(body.slots.at(-1)).toBe(at('18:15'));
  expect(body.slots).toContain(at('11:15'));
  expect(body.slots).not.toContain(at('11:30'));
  expect(body.slots).not.toContain(at('13:45'));
  expect(body.slots).toContain(at('14:00'));

  const book = (time: string) => bookLesson(learner.auth, learner.enrolmentId, at(time));
  expect((await book('11:15').expect(201)).body.instructorId).toBe(morning.id);
  expect((await book('12:00').expect(409)).body.code).toBe('SLOT_UNAVAILABLE');
  expect((await book('14:00').expect(201)).body.instructorId).toBe(evening.id);
});

it('keeps the existing learner on trial booking and scopes lists and availability', async () => {
  const { learners: [a, b], instructors, office } = await operationsFixture();
  const { rows: [enquiry] } = await pool.query(
    "INSERT INTO enquiries(learner_id,source,vehicle_type) VALUES ($1,'call','car') RETURNING id", [a.id],
  );
  const trialUrl = `/api/enquiries/${enquiry.id}/trial`;
  const options = await api().get('/api/availability').set('Authorization', office.auth)
    .query({ date: '2026-12-21', vehicleType: 'car', womanInstructor: true }).expect(200);
  expect(options.body.slots).toContain(at('19:15'));
  expect(options.body.slots).not.toContain(at('19:30'));
  const trial = await api().post(trialUrl).set('Authorization', office.auth)
    .send({ startsAt: at('10:00'), womanInstructor: true, pickup: true, pickupAddress: 'South gate' }).expect(201);
  expect(trial.body).toMatchObject({ kind: 'trial', learnerId: a.id, enrolmentId: null, instructorId: instructors[0].id,
    pickupAddress: 'South gate', startsAt: at('10:00'), endsAt: at('10:45') });
  await api().post(trialUrl).set('Authorization', office.auth).send({ startsAt: at('11:00') }).expect(409);
  expect((await pool.query('SELECT status,learner_id FROM enquiries')).rows).toEqual([{ status: 'trial_booked', learner_id: a.id }]);
  expect((await api().get('/api/calendar?date=2026-12-21').set('Authorization', office.auth).expect(200)).body.lessons).toEqual([trial.body]);
  await api().get('/api/lessons').set('Authorization', b.auth).expect(200, []);
  await api().get('/api/lessons').set('Authorization', instructors[1].auth).expect(200, []);
  await api().get('/api/lessons').set('Authorization', b.auth).query({ learnerId: a.id }).expect(403);
  await api().get('/api/availability').set('Authorization', b.auth).query({ enrolmentId: a.enrolmentId, date: '2026-12-21' }).expect(403);
  await api().post(`/api/lessons/${trial.body.id}/cancel`).set('Authorization', b.auth).expect(403);
});

it('does not allocate a second pair or bill twice when the same learner submits concurrently', async () => {
  const { learners: [a] } = await operationsFixture();
  const results = await Promise.all([true, true].map(confirm =>
    bookLesson(a.auth, a.enrolmentId, at('09:00'), confirm)));
  expect(results.map(r => r.status).sort()).toEqual([201, 409]);
  const refused = results.find(r => r.status === 409)!;
  expect(refused.body.details.alternatives[0]).toBe(at('09:45'));
  expect((await pool.query('SELECT FROM reservations')).rowCount).toBe(3);
  expect((await pool.query('SELECT FROM invoices')).rowCount).toBe(0);
  const { body } = await api().get('/api/availability').set('Authorization', a.auth)
    .query({ enrolmentId: a.enrolmentId, date: '2026-12-21' }).expect(200);
  expect(body.slots).not.toContain(at('09:15'));
  expect(body.slots).toContain(at('09:45'));
});

it('checks the requested time before asking for payment and blocks late moves', async () => {
  const { learners: [a], office } = await operationsFixture({ lessonsPurchased: 1 });
  const { body } = await bookLesson(a.auth, a.enrolmentId, at('07:00')).expect(201);
  const past = await bookLesson(a.auth, a.enrolmentId, at('06:00')).expect(400);
  expect(past.body.code).toBe('IN_THE_PAST');
  for (const time of ['19:30', '12:22']) {
    const r = await bookLesson(a.auth, a.enrolmentId, at(time)).expect(400);
    expect(r.body.code).toBe('OUTSIDE_HOURS');
  }
  const move = (auth: typeof a.auth) => api().post(`/api/lessons/${body.id}/move`)
    .set('Authorization', auth).send({ startsAt: at('19:15') });
  expect((await move(a.auth).expect(409)).body.code).toBe('TOO_LATE_TO_MOVE');
  expect((await move(office.auth).expect(200)).body.endsAt).toBe(at('20:00'));
});
