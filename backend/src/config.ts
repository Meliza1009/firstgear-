import { randomBytes } from 'node:crypto';
import { z } from 'zod';

const nodeEnv = z.enum(['development', 'test', 'production']).parse(process.env.NODE_ENV ?? 'development');
const isTest = nodeEnv === 'test';
const isProduction = nodeEnv === 'production';
const port = z.coerce.number().int().min(1).max(65535);
const databaseUrl = (isTest ? process.env.TEST_DATABASE_URL : process.env.DATABASE_URL) ?? '';
if (isTest && databaseUrl) {
  const url = new URL(databaseUrl);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) || url.pathname !== '/firstgear_test') {
    throw new Error('Use a disposable local firstgear_test database for tests.');
  }
}
if (isProduction && !databaseUrl) throw new Error('Set DATABASE_URL for production.');
const secret = process.env.JWT_SECRET;
if (isProduction && (!secret?.trim() || secret === 'change-me-to-a-long-random-string')) {
  throw new Error('Set a private JWT_SECRET for production.');
}

export const config = {
  nodeEnv, isProduction, isTest,
  port: port.parse(process.env.PORT ?? 4000),
  databaseUrl,
  databaseSsl: !isTest && process.env.DATABASE_SSL === 'true',
  jwtSecret: secret || randomBytes(32).toString('hex'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  frontendUrls: (process.env.FRONTEND_URL || 'http://localhost:5173')
    .split(',').map(value => new URL(value.trim()).origin),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: port.parse(process.env.SMTP_PORT || '1025'),
    from: process.env.SMTP_FROM || '',
  },
};
