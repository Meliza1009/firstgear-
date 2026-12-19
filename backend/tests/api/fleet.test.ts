import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';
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

it('A18 traces only the booked interval and lets staff assign an untraced fine', async () => {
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
  expect(gap.fine).toMatchObject({ tracedBy: 'none', lessonId: null, instructorId: null, learnerId: null });
  expect(gap.trace).toMatchObject({ before: { lessonId: first.id }, after: { lessonId: second.id } });
  const path = `/api/fines/${gap.fine.id}`;
  await api().patch(path).set('Authorization', office.auth).send({}).expect(400);
  await api().patch(path).set('Authorization', teacher.auth).send({ instructorId: teacher.id }).expect(403);
  const assigned = await api().patch(path).set('Authorization', office.auth).send({ instructorId: teacher.id }).expect(200);
  expect(assigned.body).toMatchObject({ tracedBy: 'staff', instructorId: teacher.id, learnerId: null });
  const fines = await api().get('/api/fines').set('Authorization', office.auth).expect(200);
  expect(fines.body).toEqual([assigned.body, match.fine]);
});
