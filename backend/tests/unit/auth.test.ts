import { expect, it } from 'vitest';
import { assertTestDatabase } from '../setup.js';
import { hashPassword, temporaryPassword, verifyPassword } from '../../src/lib/password.js';

it('verifies a temporary password and rejects incorrect and truncated credentials', async () => {
  const password = temporaryPassword();
  const hash = await hashPassword(password);
  expect(await verifyPassword(password, hash)).toBe(true);
  expect(await verifyPassword(temporaryPassword(), hash)).toBe(false);
  expect(await verifyPassword('x'.repeat(73), hash)).toBe(false);
});

it('only accepts a local firstgear_test URL without connection overrides', () => {
  assertTestDatabase('postgres://localhost:5432/firstgear_test');
  for (const url of [undefined, 'postgres://test@localhost/firstgear',
    'postgres://localhost/firstgear_test?database=firstgear', 'postgres://demo/firstgear_test']) {
    expect(() => assertTestDatabase(url)).toThrow();
  }
});
