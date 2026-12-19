import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';
import { pool } from '../../src/db/pool.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

const date = '2026-12-21';
const at = (time: string) => `${date}T${time}:00+05:30`;
type Learner = { auth: string; enrolmentId: number };

function book(learner: Learner, time: string, pickup: boolean) {
  return api().post('/api/lessons').set('Authorization', learner.auth)
    .send({ enrolmentId: learner.enrolmentId, startsAt: at(time), pickup });
}

async function slots(learner: Learner, pickup?: boolean): Promise<string[]> {
  const { body } = await api().get('/api/availability').set('Authorization', learner.auth)
    .query({ enrolmentId: learner.enrolmentId, date, pickup }).expect(200);
  return body.slots;
}

it('A25 rejects a second overlapping lesson and a move into it even when other resources are free', async () => {
  const { learners: [learner], office } = await operationsFixture();
  await bookLesson(learner.auth, learner.enrolmentId, at('07:00')).expect(201);
  const refused = await bookLesson(learner.auth, learner.enrolmentId, at('07:15')).expect(409);
  expect(refused.body.code).toBe('LEARNER_BUSY');
  expect(refused.body.details.alternatives[0]).toBe(at('07:45'));

  const { body } = await bookLesson(learner.auth, learner.enrolmentId, at('10:00')).expect(201);
  const moved = await api().post(`/api/lessons/${body.id}/move`).set('Authorization', office.auth)
    .send({ startsAt: at('07:30') }).expect(409);
  expect(moved.body.code).toBe('LEARNER_BUSY');
  const original = await pool.query(
    "SELECT id FROM reservations WHERE lesson_id=$1 AND during=tstzrange($2,$3,'[)')",
    [body.id, at('10:00'), at('10:45')]);
  expect(original.rows).toHaveLength(3);
});

it('A26 reserves travel time for both resources but only the lesson itself for the learner', async () => {
  const { learners: [a, b], office } = await operationsFixture({ instructors: 1, cars: 1 });
  await pool.query("UPDATE enrolments SET wants_pickup=true, pickup_address='South gate'");
  const { body } = await bookLesson(a.auth, a.enrolmentId, at('07:00')).expect(201);
  expect(body.pickup).toBe(true);
  const holds = await pool.query(
    `SELECT instructor_id, vehicle_id, learner_id,
            during=tstzrange($2,$3,'[)') AS travel, during=tstzrange($4,$5,'[)') AS lesson
       FROM reservations WHERE lesson_id=$1`,
    [body.id, at('06:45'), at('08:00'), at('07:00'), at('07:45')]);
  expect(holds.rows).toHaveLength(3);
  expect(holds.rows).toEqual(expect.arrayContaining([
    expect.objectContaining({ instructor_id: body.instructorId, travel: true }),
    expect.objectContaining({ vehicle_id: body.vehicleId, travel: true }),
    expect.objectContaining({ learner_id: a.id, lesson: true }),
  ]));

  const withoutPickup = await slots(b, false);
  expect(withoutPickup).not.toContain(at('07:45'));
  expect(withoutPickup).toContain(at('08:00'));
  const withPickup = await slots(b, true);
  expect(withPickup).not.toContain(at('08:00'));
  expect(withPickup).toContain(at('08:15'));
  expect(await slots(b)).toEqual(withPickup);

  expect((await book(b, '07:45', false).expect(409)).body.code).toBe('SLOT_UNAVAILABLE');
  const refused = await book(b, '08:00', true).expect(409);
  expect(refused.body.details.alternatives[0]).toBe(at('08:15'));
  const accepted = await book(b, '08:15', true).expect(201);
  expect(accepted.body.instructorId).toBe(body.instructorId);

  await api().post(`/api/lessons/${accepted.body.id}/cancel`).set('Authorization', office.auth).expect(200);
  const ordinary = await book(b, '08:00', false).expect(201);
  expect(ordinary.body).toMatchObject({ pickup: false, instructorId: body.instructorId });
});

it('A26 allows back-to-back ordinary lessons and respects the configured pick-up gap', async () => {
  const { learners: [a, b] } = await operationsFixture({ instructors: 1, cars: 1 });
  await pool.query(`INSERT INTO settings(key, value, description) VALUES ('pickup_gap_minutes', '30', 'Travel')
    ON CONFLICT (key) DO UPDATE SET value=excluded.value`);
  await pool.query("UPDATE enrolments SET pickup_address='South gate'");
  await book(a, '07:00', true).expect(201);
  expect(await slots(b, false)).not.toContain(at('08:00'));
  await book(b, '08:15', false).expect(201);
  await book(a, '09:00', false).expect(201);
});

it('blocks travel across midnight when an earlier reservation ends at the day boundary', async () => {
  const { learners: [a, b], office } = await operationsFixture({ instructors: 1, cars: 1 });
  await pool.query(`UPDATE settings SET value='"00:00"' WHERE key='opening_time'`);
  await pool.query("UPDATE enrolments SET pickup_address='South gate'");
  const day = '2026-12-22';
  await api().post(`/api/learners/${a.id}/licences`).set('Authorization', office.auth)
    .send({ vehicleType: 'car', issuedOn: '2026-11-01' }).expect(201);
  await api().post('/api/driving-tests').set('Authorization', office.auth)
    .send({ enrolmentId: a.enrolmentId, startsAt: at('22:00') }).expect(201);
  const preview = async (pickup: boolean) => (await api().get('/api/availability').set('Authorization', b.auth)
    .query({ enrolmentId: b.enrolmentId, date: day, pickup }).expect(200)).body.slots;
  expect((await preview(false))[0]).toBe(day + 'T00:00:00+05:30');
  expect((await preview(true))[0]).toBe(day + 'T00:15:00+05:30');
  await api().post('/api/lessons').set('Authorization', b.auth)
    .send({ enrolmentId: b.enrolmentId, pickup: true, startsAt: day + 'T00:15:00+05:30' }).expect(201);
});

it('keeps pick-up travel time when selecting a substitute instructor', async () => {
  const { learners: [a, b], office } = await operationsFixture();
  await pool.query("UPDATE enrolments SET pickup_address='South gate' WHERE id=$1", [a.enrolmentId]);
  const next = await book(b, '07:45', false).expect(201);
  const first = await book(a, '07:00', true).expect(201);
  expect(first.body.instructorId).not.toBe(next.body.instructorId);
  expect(first.body.vehicleId).not.toBe(next.body.vehicleId);

  const { body } = await api().post(`/api/instructors/${first.body.instructorId}/absences`)
    .set('Authorization', office.auth).send({ startsAt: at('07:00'), endsAt: at('07:45') }).expect(201);
  expect(body.moved).toEqual([]);
  expect(body.needsReschedule).toMatchObject([{ lessonId: first.body.id }]);
});

it('previews trial and move times using the right learner, excluding only the lesson being moved', async () => {
  const { office, learners: [a, b] } = await operationsFixture();
  const { rows: [enquiry] } = await pool.query(
    "INSERT INTO enquiries (learner_id,source,vehicle_type) VALUES ($1,'call','car') RETURNING id", [a.id]);
  const query = (auth: string, params: object) => api().get('/api/availability').set('Authorization', auth).query({ date, ...params });
  const trial = { enquiryId: enquiry.id, vehicleType: 'car', pickup: true };
  await book(a, '10:00', false).expect(201);
  const available = (await query(office.auth, trial).expect(200)).body.slots;
  expect(available).not.toContain(at('10:15'));
  expect(available).toContain(at('11:00'));
  await query(a.auth, trial).expect(403);
  const { body: lesson } = await api().post(`/api/enquiries/${enquiry.id}/trial`).set('Authorization', office.auth)
    .send({ startsAt: at('11:00'), pickup: true, pickupAddress: 'South gate' }).expect(201);
  const move = { lessonId: lesson.id };
  await query(b.auth, move).expect(403);
  const options = (await query(a.auth, move).expect(200)).body.slots;
  expect(options).not.toContain(at('10:15'));
  expect(options).toContain(at('11:15'));
});
