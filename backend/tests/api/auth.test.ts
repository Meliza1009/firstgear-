import { afterAll, beforeAll, expect, it } from 'vitest';
import { api, closeDatabase, createUser, resetDatabase } from '../helpers.js';
import { pool } from '../../src/db/pool.js';

beforeAll(resetDatabase);
afterAll(closeDatabase);

it('signs in and rechecks the active account and its current role on each request', async () => {
  const { id, email, password } = await createUser('office');
  const login = await api().post('/api/auth/login').send({ email: email.toUpperCase(), password }).expect(200);
  const auth = `Bearer ${login.body.token}`;
  const user = { id, email, role: 'office', fullName: 'Test office' };
  expect(login.body.user).toEqual(user);
  await api().get('/api/auth/me').set('Authorization', auth).expect(200, user);
  await pool.query("UPDATE users SET role='parent' WHERE id=$1", [id]);
  await api().get('/api/vehicles').set('Authorization', auth).expect(403);
  await pool.query('UPDATE users SET is_active=false WHERE id=$1', [id]);
  await api().get('/api/auth/me').set('Authorization', auth).expect(401);
  await api().post('/api/auth/login').send({ email, password }).expect(401);
});

it('rejects bad credentials, an invalid body and missing or malformed bearer tokens', async () => {
  const { email } = await createUser('learner');
  const bad = await api().post('/api/auth/login').send({ email, password: 'wrong' }).expect(401);
  expect(bad.body.code).toBe('BAD_CREDENTIALS');
  const invalid = await api().post('/api/auth/login').send({}).expect(400);
  expect(invalid.body.details).toEqual(expect.arrayContaining([expect.objectContaining({ path: 'email' })]));
  await api().get('/api/auth/me').expect(401);
  await api().get('/api/auth/me').set('Authorization', 'Bearer invalid').expect(401);
});

it('links signed-in learners and instructors to their profiles', async () => {
  const learner = await createUser('learner');
  const instructor = await createUser('instructor');
  const { rows: [student] } = await pool.query(
    "INSERT INTO learners(user_id,full_name,phone) VALUES ($1,'Test learner','0000000000') RETURNING id", [learner.id]);
  const { rows: [teacher] } = await pool.query(
    'SELECT id FROM instructors WHERE user_id=$1', [instructor.id]);
  for (const [login, profile] of [[learner, { learnerId: student.id }], [instructor, { instructorId: teacher.id }]] as const) {
    const { body } = await api().post('/api/auth/login').send({ email: login.email, password: login.password }).expect(200);
    expect(body.user).toMatchObject(profile);
    await api().get('/api/auth/me').set('Authorization', login.auth).expect(200, body.user);
  }
});
