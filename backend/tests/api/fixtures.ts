import '../setup.js';
import { existsSync } from 'node:fs';
import type request from 'supertest';
import { afterAll, describe } from 'vitest';
import { db, loadModule, type Role } from '../../src/app.js';
import { config } from '../../src/config.js';

type Helpers = {
  api(): ReturnType<typeof request>;
  resetDatabase(): Promise<void>;
  closeDatabase(): Promise<void>;
  createUser(role: Role): Promise<{ id: number; email: string; auth: string }>;
};

// Only the shared test setup may reset data. Never fall back to the development URL.
const helpers = config.isTest && config.databaseUrl && db
  ? await loadModule<Helpers>('../tests/helpers', ['api', 'resetDatabase', 'closeDatabase', 'createUser'])
  : undefined;
const scheduling = existsSync(new URL('../../src/modules/scheduling/routes.ts', import.meta.url));
export const integration = describe.skipIf(!helpers);
export const trialIntegration = describe.skipIf(!helpers || !scheduling);

export async function fixture() {
  if (!helpers || !db) throw new Error('The shared API helpers and local firstgear_test are required.');
  const { rows } = await db.pool.query('SELECT current_database() AS name');
  if (rows[0].name !== 'firstgear_test') throw new Error('Refusing to reset this database.');
  await helpers.resetDatabase();
  return { api: helpers.api, pool: db.pool, createUser: helpers.createUser };
}

afterAll(async () => { await helpers?.closeDatabase(); });
