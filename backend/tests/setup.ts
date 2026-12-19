import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const env = fileURLToPath(new URL('../../.env', import.meta.url));
if (existsSync(env)) process.loadEnvFile(env);

export function assertTestDatabase(connection: string | undefined): asserts connection is string {
  if (!connection) throw new Error('Set TEST_DATABASE_URL to the disposable local firstgear_test database.');
  let url: URL;
  try {
    url = new URL(connection);
  } catch {
    throw new Error('Invalid test database URL.');
  }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) ||
      !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
      url.pathname !== '/firstgear_test' || url.search || url.hash) {
    throw new Error('Only a local firstgear_test database may be reset.');
  }
}

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? '';
process.env.DATABASE_SSL = 'false';
process.env.SMTP_HOST = '';
process.env.JWT_SECRET = randomBytes(32).toString('hex');
