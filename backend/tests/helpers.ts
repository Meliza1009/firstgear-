import { assertTestDatabase } from './setup.js';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { app } from '../src/app.js';
import { clock } from '../src/clock.js';
import { config } from '../src/config.js';
import { migrate } from '../src/db/migrate.js';
import { pool } from '../src/db/pool.js';
import { signToken, type Role } from '../src/lib/jwt.js';
import { hashPassword, temporaryPassword } from '../src/lib/password.js';

export { app };
export const api = () => request(app);
export const closeDatabase = () => pool.end();

export async function resetDatabase() {
  assertTestDatabase(process.env.TEST_DATABASE_URL);
  if (!config.isTest || config.databaseUrl !== process.env.TEST_DATABASE_URL) {
    throw new Error('The application must be connected to TEST_DATABASE_URL in test mode.');
  }
  clock.setTestNow(null);
  const client = await pool.connect();
  try {
    const { rows } = await client.query('SELECT current_database() AS name');
    if (rows[0].name !== 'firstgear_test') throw new Error('Unsafe database reset refused.');
    await client.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');
  } finally {
    client.release();
  }
  await migrate(pool, () => {});
}

export async function createUser(role: Role) {
  const email = `${role}-${randomUUID()}@firstgear.demo`;
  const password = temporaryPassword();
  const { rows: [user] } = await pool.query<{ id: number }>(
    `INSERT INTO users(email,full_name,role,password_hash,created_at)
     VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [email, `Test ${role}`, role, await hashPassword(password), clock.now()],
  );
  if (role === 'instructor') {
    await pool.query('INSERT INTO instructors(user_id,hourly_rate_paise) VALUES ($1,30000)', [user.id]);
  }
  const token = signToken(user.id, role);
  return { id: user.id, email, password, token, auth: `Bearer ${token}` };
}
