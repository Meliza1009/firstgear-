import '../setup.js';
import { afterAll, beforeEach, expect, it } from 'vitest';
import { pool } from '../../src/db/pool.js';
import { temporaryPassword } from '../../src/lib/password.js';
import { api, closeDatabase, createUser, resetDatabase } from '../helpers.js';
import { bookLesson, operationsFixture } from '../operations.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

const login = (email: string, password: string) => api().post('/api/auth/login').send({ email, password });
const at = (hour: string) => `2026-12-21T${hour}:00+05:30`;

it('A31 checks the current password and restricts who may issue a replacement', async () => {
  const learner = await createUser('learner');
  const office = await createUser('office');
  const owner = await createUser('owner');
  const change = (currentPassword: string, newPassword: string) =>
    api().post('/api/auth/change-password').set('Authorization', learner.auth).send({ currentPassword, newPassword });
  const reset = (auth: string, id: number) =>
    api().post(`/api/users/${id}/temporary-password`).set('Authorization', auth);

  const next = temporaryPassword();
  await change(learner.password, 'short').expect(400);
  await change(learner.password, 'अ'.repeat(25)).expect(400);
  const wrong = await change(temporaryPassword(), next).expect(401);
  expect(wrong.body.code).toBe('BAD_CREDENTIALS');
  await change(learner.password, next).expect(204);
  await login(learner.email, learner.password).expect(401);
  const signedIn = await login(learner.email, next).expect(200);
  await reset(`Bearer ${signedIn.body.token}`, learner.id).expect(403);
  await reset(office.auth, owner.id).expect(403);
  const replacement = await reset(office.auth, learner.id).expect(200);
  await login(learner.email, next).expect(401);
  await login(learner.email, replacement.body.temporaryPassword).expect(200);
  const staff = await reset(owner.auth, office.id).expect(200);
  await login(office.email, staff.body.temporaryPassword).expect(200);
});

it('A32 applies the owner’s revised price to the next extra lesson', async () => {
  const { office, learners: [learner], courseId } = await operationsFixture({ learners: 1, lessonsPurchased: 1 });
  const owner = await createUser('owner');
  const setting = (auth: string, key: string, value: unknown) =>
    api().put(`/api/settings/${key}`).set('Authorization', auth).send({ value });
  const course = (auth: string, pricePaise: number) =>
    api().patch(`/api/courses/${courseId}`).set('Authorization', auth).send({ pricePaise });

  await course(office.auth, 900000).expect(403);
  await course(owner.auth, 1.5).expect(400);
  await course(owner.auth, 900000).expect(200);
  const { body } = await api().get('/api/courses').set('Authorization', office.auth).expect(200);
  expect(body).toContainEqual(expect.objectContaining({ id: courseId, pricePaise: 900000 }));

  await setting(office.auth, 'extra_lesson_price_paise', 49500).expect(403);
  await setting(owner.auth, 'clock_offset_seconds', 500).expect(400);
  await setting(owner.auth, 'extra_lesson_price_paise', -1).expect(400);
  await setting(owner.auth, 'slot_step_minutes', 0).expect(400);
  await setting(owner.auth, 'closing_time', '05:59').expect(400);
  await setting(owner.auth, 'opening_time', '06:15').expect(200);
  await setting(owner.auth, 'morning_shift', { start: '12:00', end: '06:00' }).expect(400);
  await setting(owner.auth, 'extra_lesson_price_paise', 49500).expect(200);
  await bookLesson(learner.auth, learner.enrolmentId, at('07:00')).expect(201);
  const quote = await bookLesson(learner.auth, learner.enrolmentId, at('09:00')).expect(409);
  expect(quote.body).toMatchObject({ code: 'EXTRA_LESSON_NEEDS_CONFIRMATION', details: { pricePaise: 49500 } });
  await bookLesson(learner.auth, learner.enrolmentId, at('09:00'), true).expect(201);
  const { rows } = await pool.query('SELECT sum(amount_paise)::int AS total FROM invoice_lines');
  expect(rows[0].total).toBe(49500);
});

it('A33 creates a bookable instructor, keeps pay private and restricts edits to the owner', async () => {
  const { office, learners: [learner] } = await operationsFixture({ instructors: 0, learners: 1 });
  const owner = await createUser('owner');
  const input = {
    fullName: 'Demo Instructor', email: 'teacher@firstgear.demo', isWoman: true,
    worksMorning: true, worksEvening: false, hourlyRatePaise: 30000,
  };
  const path = '/api/instructors';
  await api().post(path).set('Authorization', office.auth).send(input).expect(403);
  await api().post(path).set('Authorization', owner.auth).send({ ...input, worksMorning: false }).expect(400);
  const created = await api().post(path).set('Authorization', owner.auth).send(input).expect(201);
  const session = await login(input.email, created.body.temporaryPassword).expect(200);
  const id = session.body.user.instructorId;
  const duplicate = await api().post(path).set('Authorization', owner.auth)
    .send({ ...input, email: input.email.toUpperCase() }).expect(409);
  expect(duplicate.body.code).toBe('EMAIL_IN_USE');

  const edit = (auth: string) =>
    api().patch(`${path}/${id}`).set('Authorization', auth).send({ hourlyRatePaise: 32000 });
  await edit(office.auth).expect(403);
  await edit(owner.auth).expect(200);
  const ownView = await api().get(path).set('Authorization', owner.auth).expect(200);
  expect(ownView.body).toEqual([expect.objectContaining({ id, email: input.email, hourlyRatePaise: 32000 })]);
  const staffView = await api().get(path).set('Authorization', office.auth).expect(200);
  expect(staffView.body[0]).not.toHaveProperty('hourlyRatePaise');
  expect(staffView.body[0]).not.toHaveProperty('email');
  const booked = await bookLesson(learner.auth, learner.enrolmentId, at('07:00')).expect(201);
  expect(booked.body.instructorId).toBe(id);
  const disabled = await api().patch(`${path}/${id}`).set('Authorization', owner.auth)
    .send({ isActive: false }).expect(409);
  expect(disabled.body.code).toBe('ACTIVE_BOOKINGS');
});
