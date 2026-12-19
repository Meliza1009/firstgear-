import type { Request, RequestHandler } from 'express';
import { forbidden, unauthorized } from '../lib/errors.js';
import { verifyToken, type Role } from '../lib/jwt.js';
import { activeUser, type AuthUser } from '../modules/auth/service.js';

export type { AuthUser };
export const STAFF = ['owner', 'office'] as const;

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const authenticate: RequestHandler = async (req, _res, next) => {
  const match = /^Bearer ([^\s]+)$/i.exec(req.get('authorization') ?? '');
  if (!match) throw unauthorized();
  const { userId } = verifyToken(match[1]);
  req.user = await activeUser(userId);
  next();
};

export function currentUser(req: Request): AuthUser {
  if (!req.user) throw unauthorized();
  return req.user;
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!roles.includes(currentUser(req).role)) throw forbidden();
    next();
  };
}
