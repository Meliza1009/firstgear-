import { pool } from '../../db/pool.js';
import { forbidden, HttpError, notFound, unauthorized } from '../../lib/errors.js';
import { signToken, type Role } from '../../lib/jwt.js';
import { hashPassword, temporaryPassword, verifyPassword } from '../../lib/password.js';

export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  learnerId: number | null;
  instructorId: number | null;
}

const userQuery = (withHash = false) => `
  SELECT u.id, u.email, u.full_name AS "fullName", u.role,
         l.id AS "learnerId", i.id AS "instructorId"${withHash ? ', u.password_hash AS hash' : ''}
  FROM users u
  LEFT JOIN learners l ON l.user_id = u.id AND u.role = 'learner'
  LEFT JOIN instructors i ON i.user_id = u.id AND u.role = 'instructor' AND i.is_active
  WHERE u.is_active AND (u.role <> 'instructor' OR i.id IS NOT NULL)
`;

export async function activeUser(id: number): Promise<AuthUser> {
  const { rows } = await pool.query<AuthUser>(userQuery() + ' AND u.id = $1', [id]);
  if (!rows[0]) throw unauthorized();
  return rows[0];
}

export function publicUser({ id, email, fullName, role, learnerId, instructorId }: AuthUser) {
  return { id, email, fullName, role, learnerId: learnerId ?? undefined, instructorId: instructorId ?? undefined };
}

export async function login(email: string, password: string) {
  const { rows } = await pool.query<AuthUser & { hash: string }>(
    userQuery(true) + ' AND lower(u.email) = lower($1)', [email],
  );
  const user = rows[0];
  if (!user || !await verifyPassword(password, user.hash)) {
    throw new HttpError(401, 'BAD_CREDENTIALS', 'The email or password is incorrect.');
  }
  return { token: signToken(user.id, user.role), user: publicUser(user) };
}

export async function changePassword(actor: AuthUser, current: string, next: string) {
  const { rows: [user] } = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id=$1 AND is_active', [actor.id]);
  if (!user || !await verifyPassword(current, user.password_hash)) {
    throw new HttpError(401, 'BAD_CREDENTIALS', 'Your current password is incorrect.');
  }
  // A reset that happened during password verification must not be overwritten.
  const updated = await pool.query(
    'UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3 AND is_active',
    [await hashPassword(next), actor.id, user.password_hash],
  );
  if (!updated.rowCount) throw unauthorized();
}

export async function resetPassword(actor: AuthUser, userId: number) {
  if (actor.role !== 'office' && actor.role !== 'owner') throw forbidden();
  const { rows: [user] } = await pool.query<{ role: Role }>(
    'SELECT role FROM users WHERE id=$1 AND is_active', [userId]);
  if (!user) throw notFound();
  if (actor.role === 'office' && user.role !== 'learner' && user.role !== 'parent') throw forbidden();

  const password = temporaryPassword();
  const updated = await pool.query(
    'UPDATE users SET password_hash=$1 WHERE id=$2 AND role=$3 AND is_active',
    [await hashPassword(password), userId, user.role],
  );
  if (!updated.rowCount) throw notFound();
  return { temporaryPassword: password };
}
