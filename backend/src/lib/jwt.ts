import jwt, { type SignOptions } from 'jsonwebtoken';
import { config } from '../config.js';
import { unauthorized } from './errors.js';

export const ROLES = ['owner', 'office', 'instructor', 'learner', 'parent'] as const;
export type Role = typeof ROLES[number];

export function signToken(userId: number, role: Role) {
  return jwt.sign({ userId, role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: config.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): { userId: number; role: Role } {
  let claims: jwt.JwtPayload | string;
  try {
    claims = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw unauthorized();
  }
  if (typeof claims === 'string' || !Number.isSafeInteger(claims.userId) ||
      claims.userId < 1 || !ROLES.includes(claims.role) || !claims.exp) {
    throw unauthorized();
  }
  return { userId: claims.userId, role: claims.role };
}
