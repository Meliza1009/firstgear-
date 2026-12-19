import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';
import { clock } from '../../src/clock.js';
import { pool } from '../../src/db/pool.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

it('A18 saves papers, service, and fuel and shows dates and whole-paise totals', async () => {
  const { office, cars: [car], instructors: [teacher], learners: [learner] } = await operationsFixture();
  const path = `/api/vehicles/${car.id}`;
  await api().get('/api/vehicles').set('Authorization', learner.auth).expect(403);
  await api().get('/api/vehicles').set('Authorization', teacher.auth).expect(200);
  await api().get(path).set('Authorization', teacher.auth).expect(403);
  await api().post(`${path}/services`).set('Authorization', teacher.auth).expect(403);

  const paper = { title: 'Insurance', expiresOn: '2026-12-30' };
  const { body } = await api().post(`${path}/papers`).set('Authorization', office.auth).send(paper).expect(201);
  const upload = (mime: string, bytes: Buffer) => api().post(`/api/vehicle-papers/${body.id}/file`)
    .set('Authorization', office.auth).query({ filename: 'Car insurance.pdf' }).type(mime).send(bytes);
  const file = Buffer.from('%PDF-1.7\n%%EOF');
  await upload('image/png', file).expect(400).expect(response => expect(response.body.code).toBe('FILE_TYPE'));
  await upload('application/pdf', Buffer.alloc(2097153)).expect(413);
  const saved = await upload('application/pdf', file).expect(201);
  const { rows: [stored] } = await pool.query('SELECT content FROM files WHERE id=$1 AND vehicle_id=$2',
    [saved.body.id, car.id]);
  expect(stored.content.equals(file)).toBe(true);

  const service = { serviceDate: '2026-12-20', costPaise: 125000, description: 'Replace tyre' };
  const fuel = { fuelDate: '2026-12-21', costPaise: 30000, note: 'Petrol' };
  const nextServiceDueOn = '2027-01-31';
  await api().post(`${path}/services`).set('Authorization', office.auth).send({ ...service, nextServiceDueOn }).expect(201);
  await api().post(`${path}/fuel`).set('Authorization', office.auth).send({ ...fuel, costPaise: 0 }).expect(400);
  await api().post(`${path}/fuel`).set('Authorization', office.auth).send(fuel).expect(201);
  const detail = await api().get(path).set('Authorization', office.auth).expect(200);
  expect(detail.body).toMatchObject({
    status: 'available', nextServiceDueOn, nearestPaperExpiry: paper.expiresOn,
    papers: [{ ...paper, fileId: saved.body.id, filename: 'Car insurance.pdf' }], services: [service], fuel: [fuel],
    totals: { servicePaise: 125000, fuelPaise: 30000, totalPaise: 155000 },
  });
});

it('A18 traces the booked interval and the instructor between lessons, with staff override', async () => {
  const { office, learners: [learner], instructors: [teacher] } = await operationsFixture({ cars: 1 });
  const at = (time: string) => `2026-12-21T${time}:00+05:30`;
  const lesson = (time: string) => bookLesson(learner.auth, learner.enrolmentId, at(time)).expect(201);
  const { body: first } = await lesson('07:00');
  const { body: second } = await lesson('08:00');
  const record = (time: string) => api().post('/api/fines').set('Authorization', office.auth).send({
    vehicleId: first.vehicleId, offenceAt: at(time), description: 'Signal violation', amountPaise: 50000,
  }).expect(201);
  const { body: match } = await record('07:30');
  expect(match.fine).toMatchObject({
    lessonId: first.id, learnerId: learner.id, instructorId: first.instructorId, tracedBy: 'system',
    learnerName: first.learnerName, instructorName: first.instructorName,
  });
  const { body: gap } = await record('07:45');
  expect(gap.fine).toMatchObject({ tracedBy: 'system', traceBasis: 'between_lessons', lessonId: null, instructorId: first.instructorId, learnerId: null });
  expect(gap.trace).toMatchObject({ basis: 'between_lessons', before: { lessonId: first.id }, after: { lessonId: second.id } });
  const path = `/api/fines/${gap.fine.id}`;
  await api().patch(path).set('Authorization', office.auth).send({}).expect(400);
  await api().patch(path).set('Authorization', teacher.auth).send({ instructorId: teacher.id }).expect(403);
  const assigned = await api().patch(path).set('Authorization', office.auth).send({ instructorId: teacher.id }).expect(200);
  expect(assigned.body).toMatchObject({ tracedBy: 'staff', traceBasis: 'manual', instructorId: teacher.id, learnerId: null });
  const fines = await api().get('/api/fines').set('Authorization', office.auth).expect(200);
  expect(fines.body).toEqual([assigned.body, match.fine]);
});

it('A18 stops tracing a test at the instant its vehicle is released early', async () => {
  const { office, learners: [learner], cars: [car] } = await operationsFixture({ cars: 1 });
  const at = (time: string) => `2026-12-21T${time}:00+05:30`;
  const post = (path: string) => api().post('/api/' + path).set('Authorization', office.auth);
  await post(`learners/${learner.id}/licences`).send({ vehicleType: 'car', issuedOn: '2026-11-01' }).expect(201);
  const { body: { test } } = await post('driving-tests').send({
    enrolmentId: learner.enrolmentId, startsAt: at('08:00'), vehicleId: car.id,
  }).expect(201);
  clock.setTestNow(new Date(at('08:15')));
  await post(`driving-tests/${test.id}/outcome`).send({ outcome: 'failed' }).expect(200);
  clock.setTestNow(new Date(at('10:00')));
  const record = async (time: string) => (await post('fines').send({
    vehicleId: car.id, offenceAt: at(time), description: 'Signal violation', amountPaise: 50000,
  }).expect(201)).body.fine;
  expect(await record('08:14')).toMatchObject({ drivingTestId: test.id, learnerId: learner.id });
  expect(await record('08:15')).toMatchObject({ drivingTestId: null, learnerId: null, tracedBy: 'none' });
});

it('A33 / A27 adds a bookable car and warns of bookings beyond the final insured day', async () => {
  const { office, instructors: [instructor], learners: [learner] } = await operationsFixture({ cars: 0 });
  const input = { label: 'School car', plate: 'demo-01', vehicleType: 'car', nextServiceDueOn: '2027-02-03' };
  const create = () => api().post('/api/vehicles').send(input);
  await create().set('Authorization', instructor.auth).expect(403);
  const { body: vehicle } = await create().set('Authorization', office.auth).expect(201);
  expect(vehicle).toMatchObject({ ...input, plate: 'DEMO-01', insuranceExpiresOn: null, status: 'available' });
  const path = `/api/vehicles/${vehicle.id}`;
  const edit = (fields: object) => api().patch(path).set('Authorization', office.auth).send(fields);
  await api().post('/api/vehicles').set('Authorization', office.auth)
    .send({ ...input, label: 'Duplicate', plate: 'DEMO-01' }).expect(409)
    .expect(response => expect(response.body.code).toBe('PLATE_IN_USE'));
  await api().patch(path).set('Authorization', learner.auth).send({ label: 'Changed' }).expect(403);
  await edit({ insuranceExpiresOn: 'not a date' }).expect(400);
  const { body: lesson } = await bookLesson(learner.auth, learner.enrolmentId, '2026-12-25T12:00:00+05:30').expect(201);
  const { body: edited } = await edit({ insuranceExpiresOn: '2026-12-24' }).expect(200);
  expect(edited).toMatchObject({ lessonsAfterInsurance: 1, nextServiceDueOn: input.nextServiceDueOn });
  const { body: detail } = await api().get(path).set('Authorization', office.auth).expect(200);
  expect(detail.insuranceConflicts).toMatchObject([{ id: lesson.id, learnerName: lesson.learnerName }]);
  const slots = async (date: string) => (await api().get('/api/availability').set('Authorization', office.auth)
    .query({ vehicleType: 'car', date }).expect(200)).body.slots;
  expect((await slots('2026-12-24')).length).toBeGreaterThan(0);
  expect(await slots('2026-12-25')).toEqual([]);
  await bookLesson(learner.auth, learner.enrolmentId, '2026-12-25T13:00:00+05:30').expect(409);
  await edit({ isActive: false }).expect(409);
  const { body: extended } = await edit({ insuranceExpiresOn: '2026-12-25' }).expect(200);
  expect(extended.lessonsAfterInsurance).toBe(0);
});

it('A16 cancels only future garage visits and restores lessons that are now covered', async () => {
  const { office, cars: [vehicle], learners: [learner] } = await operationsFixture({ cars: 1 });
  await bookLesson(learner.auth, learner.enrolmentId, '2026-12-21T08:00:00+05:30').expect(201);
  const add = (start: string) => api().post(`/api/vehicles/${vehicle.id}/garage`).set('Authorization', office.auth)
    .send({ startsAt: `2026-12-21T${start}:00+05:30`, endsAt: '2026-12-21T10:00:00+05:30' }).expect(201);
  const cancel = (id: number) => api().delete(`/api/vehicle-unavailability/${id}`).set('Authorization', office.auth);
  const { body: planned } = await add('07:00');
  expect(planned.needsReschedule).toHaveLength(1);
  await cancel(planned.unavailability.id).expect(204);
  expect((await pool.query('SELECT needs_reschedule FROM lessons')).rows).toEqual([{ needs_reschedule: false }]);
  const { body: started } = await add('06:00');
  await cancel(started.unavailability.id).expect(409)
    .expect(response => expect(response.body.code).toBe('ALREADY_STARTED'));
});
