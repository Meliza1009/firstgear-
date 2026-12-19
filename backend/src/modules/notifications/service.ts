import type { Pool } from 'pg';
import { clock } from '../../clock.js';
import { notFound } from '../../lib/errors.js';
import { isoIst } from '../../lib/time.js';

export async function listNotifications(pool: Pool, userId: number) {
  // Count across the whole inbox before applying the display limit.
  const { rows } = await pool.query(`
    SELECT id, kind, title, body, link, created_at AS "createdAt", read_at AS "readAt",
      (count(*) FILTER (WHERE read_at IS NULL) OVER ())::int AS unread
    FROM notifications WHERE user_id = $1 ORDER BY created_at DESC, id DESC LIMIT 50`, [userId]);
  return {
    unread: rows[0]?.unread ?? 0,
    items: rows.map(({ unread, createdAt, readAt, ...item }) => ({
      ...item, createdAt: isoIst(createdAt), readAt: readAt && isoIst(readAt),
    })),
  };
}

export async function markRead(pool: Pool, userId: number, id: number) {
  const result = await pool.query(`
    UPDATE notifications SET read_at = COALESCE(read_at, $3)
    WHERE user_id = $1 AND id = $2`, [userId, id, clock.now()]);
  if (!result.rowCount) throw notFound();
}

export async function markAllRead(pool: Pool, userId: number) {
  await pool.query(`
    UPDATE notifications SET read_at = $2 WHERE user_id = $1 AND read_at IS NULL`, [userId, clock.now()]);
}
