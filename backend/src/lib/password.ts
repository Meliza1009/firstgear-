import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';

export function hashPassword(password: string) {
  if (bcrypt.truncates(password)) throw new RangeError('Password exceeds 72 bytes.');
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password: string, hash: string) {
  return !bcrypt.truncates(password) && bcrypt.compare(password, hash);
}

export function temporaryPassword() {
  return randomBytes(18).toString('base64url');
}
