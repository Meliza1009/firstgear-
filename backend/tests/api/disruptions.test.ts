import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';
import { pool } from '../../src/db/pool.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

const at = (time: string) => `2026-12-21T${time}:00+05:30`;

it('rejects null characters in disruption notes before blocking any resource', async () => {
  const { office, cars: [car], instructors: [teacher] } = await operationsFixture();
  const report = await api().post(`/api/vehicles/${car.id}/breakdowns`).set('Authorization', office.auth)
    .send({ note: 'Flat\0tyre' }).expect(400);
  expect(report.body.details).toMatchObject([{ path: 'note' }]);
  const absence = await api().post(`/api/instructors/${teacher.id}/absences`).set('Authorization', office.auth)
    .send({ startsAt: at('07:00'), endsAt: at('09:00'), reason: 'Sick\0leave' }).expect(400);
  expect(absence.body.details).toMatchObject([{ path: 'reason' }]);
  const calendar = await api().get('/api/calendar?date=2026-12-21').set('Authorization', office.auth).expect(200);
  expect(calendar.body).toMatchObject({ unavailability: [], absences: [] });
});

it('A15 accepts only one concurrent breakdown and replaces the car in chronological order', async () => {
  const { cars, learners: [a, b], instructors, office } = await operationsFixture();
  const later = await bookLesson(a.auth, a.enrolmentId, at('07:45')).expect(201);
  const earlier = await bookLesson(b.auth, b.enrolmentId, at('07:00')).expect(201);
  const reports = await Promise.all(instructors.map(i =>
    api().post(`/api/vehicles/${cars[0].id}/breakdowns`).set('Authorization', i.auth).send({ note: 'Flat tyre' })));
  expect(reports.map(r => r.status).sort()).toEqual([201, 409]);
  expect(reports.find(r => r.status === 409)?.body.code).toBe('ALREADY_UNAVAILABLE');
  expect(reports.find(r => r.status === 201)?.body).toMatchObject({
    moved: [earlier, later].map(({ body }) => ({
      lessonId: body.id, learnerName: body.learnerName, learnerPhone: expect.any(String),
      startsAt: body.startsAt, from: cars[0].label, to: cars[1].label,
    })),
    needsReschedule: [],
  });

  const { rows } = await pool.query(
    `SELECT l.id FROM lessons l
       JOIN reservations v ON v.lesson_id=l.id AND v.vehicle_id=l.vehicle_id
       JOIN reservations i ON i.lesson_id=l.id AND i.instructor_id=l.instructor_id
      WHERE l.vehicle_id=$1 AND i.during=v.during AND v.during=tstzrange(l.starts_at,l.ends_at,'[)')
      ORDER BY l.starts_at`, [cars[1].id]);
  expect(rows).toEqual([{ id: earlier.body.id }, { id: later.body.id }]);
  const notices = await pool.query("SELECT user_id FROM notifications WHERE kind IN ('breakdown','reassigned')");
  expect(notices.rows.map((r: { user_id: number }) => r.user_id).sort()).toEqual(
    [office.id, a.userId, b.userId, ...instructors.map(i => i.userId)].sort());
  const path = `/api/vehicles/${cars[0].id}`;
  const desk = await api().get(path).set('Authorization', office.auth).expect(200);
  expect(desk.body.moved).toEqual(reports.find(r => r.status === 201)?.body.moved);
  const alerts = await pool.query("SELECT user_id,link FROM notifications WHERE kind='vehicle_moved'");
  expect(alerts.rows).toEqual([earlier, later].map(() => ({
    user_id: office.id, link: `/office/fleet/${cars[0].id}`,
  })));
  await api().post(`${path}/restore`).set('Authorization', office.auth).expect(200);
  expect((await api().get(path).set('Authorization', office.auth).expect(200)).body.moved).toEqual([]);
});

it('A15 keeps moved contacts on the vehicle page when the office reports the breakdown', async () => {
  const { office, learners: [learner] } = await operationsFixture();
  const { body: lesson } = await bookLesson(learner.auth, learner.enrolmentId, at('08:00')).expect(201);
  const path = `/api/vehicles/${lesson.vehicleId}`;
  const { body } = await api().post(`${path}/breakdowns`).set('Authorization', office.auth).expect(201);
  expect(body.moved).toMatchObject([{ lessonId: lesson.id, learnerPhone: expect.any(String) }]);
  const contacts = async () => (await api().get(path).set('Authorization', office.auth).expect(200)).body.moved;
  expect(await contacts()).toEqual(body.moved);
  await api().post(`${path}/restore`).set('Authorization', office.auth).expect(200);
  expect(await contacts()).toEqual([]);
});

it('A16 keeps flagged lessons uncounted, permits free cancellation and restores future slots', async () => {
  const { cars: [car], learners: [learner], office } = await operationsFixture({ cars: 1 });
  const first = await bookLesson(learner.auth, learner.enrolmentId, at('07:00')).expect(201);
  const second = await bookLesson(learner.auth, learner.enrolmentId, at('08:00')).expect(201);
  const report = await api().post(`/api/vehicles/${car.id}/breakdowns`).set('Authorization', office.auth).expect(201);
  expect(report.body.moved).toEqual([]);
  expect(report.body.needsReschedule).toMatchObject([first, second].map(r =>
    ({ lessonId: r.body.id, reason: 'No free car at that time' })));
  const queue = () => api().get('/api/reschedule-queue').set('Authorization', office.auth).expect(200);
  expect((await queue()).body.lessons).toMatchObject([first, second].map(r =>
    ({ id: r.body.id, status: 'booked', needsReschedule: true, learnerPhone: expect.any(String) })));
  const notices = await pool.query("SELECT DISTINCT user_id FROM notifications WHERE kind='reschedule'");
  expect(notices.rows.map((r: {user_id: number}) => r.user_id).sort()).toEqual([office.id, learner.userId].sort());

  await api().post(`/api/lessons/${first.body.id}/cancel`).set('Authorization', learner.auth)
    .expect(200, { status: 'cancelled', counted: false });
  await api().post(`/api/vehicles/${car.id}/restore`).set('Authorization', office.auth).expect(200);
  expect((await queue()).body.lessons).toEqual([]);
  await api().post(`/api/vehicles/${car.id}/restore`).set('Authorization', office.auth).expect(409);
  const lessons = await pool.query('SELECT status,needs_reschedule FROM lessons ORDER BY id');
  expect(lessons.rows).toEqual([
    { status: 'cancelled', needs_reschedule: false }, { status: 'booked', needs_reschedule: false },
  ]);
});

it('A17 preserves a woman instructor requirement and keeps flags until both resources are free', async () => {
  const { office, learners: [learner], instructors, cars: [car] } =
    await operationsFixture({ cars: 1, instructors: 3 });
  await pool.query('UPDATE instructors SET is_woman=true WHERE id=$1', [instructors[2].id]);
  await pool.query('UPDATE enrolments SET wants_woman_instructor=true WHERE id=$1', [learner.enrolmentId]);
  const { body: lesson } = await bookLesson(learner.auth, learner.enrolmentId, at('08:00')).expect(201);
  const absent = (id: number) => api().post(`/api/instructors/${id}/absences`).set('Authorization', office.auth)
    .send({ startsAt: at('07:00'), endsAt: at('09:00') }).expect(201);
  const { body: moved } = await absent(lesson.instructorId);
  expect(moved.moved).toMatchObject([{ lessonId: lesson.id, to: 'Test instructor 3' }]);
  const { body: blocked } = await absent(instructors[2].id);
  expect(blocked.needsReschedule).toMatchObject([{ lessonId: lesson.id }]);
  await api().post(`/api/vehicles/${car.id}/breakdowns`).set('Authorization', office.auth).expect(201);
  await api().post(`/api/vehicles/${car.id}/restore`).set('Authorization', office.auth).expect(200);
  const read = async () => (await api().get('/api/lessons').set('Authorization', learner.auth).expect(200)).body[0];
  expect(await read()).toMatchObject({ needsReschedule: true, instructorId: instructors[2].id });
  await api().delete(`/api/instructors/${instructors[2].id}/absences/${blocked.absence.id}`)
    .set('Authorization', office.auth).expect(204);
  expect(await read()).toMatchObject({ needsReschedule: false, instructorId: instructors[2].id });
});

it('uses the most practised free test car and flags the test when the remaining cars are blocked', async () => {
  const { office, learners: [learner], instructors: [teacher], cars: [original, spare, preferred] } =
    await operationsFixture({ cars: 3 });
  await pool.query(
    `INSERT INTO lessons(learner_id,enrolment_id,kind,instructor_id,vehicle_id,starts_at,ends_at,status,
                         actual_minutes,pay_rate_paise,completed_at)
     VALUES ($1,$2,'course',$3,$4,$5,$6,'completed',45,30000,$6)`,
    [learner.id, learner.enrolmentId, teacher.id, preferred.id, '2026-12-20T08:00+05:30', '2026-12-20T08:45+05:30']);
  const { rows: [test] } = await pool.query(
    `WITH licence AS (
       INSERT INTO learner_licences(learner_id,vehicle_type,issued_on) VALUES ($1,'car','2026-11-01') RETURNING id
     )
     INSERT INTO driving_tests(learner_id,enrolment_id,licence_id,vehicle_id,starts_at,ends_at,attempt_no)
     SELECT $1,$2,id,$3,$4,$5,1 FROM licence RETURNING id`,
    [learner.id, learner.enrolmentId, original.id, at('10:00'), at('12:00')]);
  await pool.query(`INSERT INTO reservations(driving_test_id,vehicle_id,during)
    SELECT id,vehicle_id,tstzrange(starts_at,ends_at,'[)') FROM driving_tests`);
  const garage = (id: number) => api().post(`/api/vehicles/${id}/garage`).set('Authorization', office.auth)
    .send({ startsAt: at('11:00'), endsAt: at('12:00') }).expect(201);
  expect((await garage(original.id)).body.moved).toMatchObject([
    { drivingTestId: test.id, from: original.label, to: preferred.label },
  ]);
  const carForTest = await pool.query('SELECT vehicle_id FROM reservations WHERE driving_test_id=$1', [test.id]);
  expect(carForTest.rows).toEqual([{ vehicle_id: preferred.id }]);
  await garage(spare.id);
  const result = await api().post(`/api/vehicles/${preferred.id}/breakdowns`).set('Authorization', office.auth).expect(201);
  expect(result.body.needsReschedule).toMatchObject([{ drivingTestId: test.id }]);
  const queue = async () => (await api().get('/api/reschedule-queue').set('Authorization', office.auth).expect(200)).body.tests;
  expect(await queue()).toMatchObject([{ id: test.id, needsReschedule: true }]);
  await api().post(`/api/vehicles/${preferred.id}/restore`).set('Authorization', office.auth).expect(200);
  expect(await queue()).toEqual([]);
});
