import { pool } from '../../db/pool.js';
import { HttpError, unauthorized } from '../../lib/errors.js';
import { signToken, type Role } from '../../lib/jwt.js';
import { verifyPassword } from '../../lib/password.js';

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

export function publicUser({ id, fullName, role, learnerId, instructorId }: AuthUser) {
  return { id, fullName, role, learnerId: learnerId ?? undefined, instructorId: instructorId ?? undefined };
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
