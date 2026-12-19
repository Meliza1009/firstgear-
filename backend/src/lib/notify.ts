import type { PoolClient } from 'pg';
import { clock } from '../clock.js';

interface Notice {
  userId: number;
  kind: string;
  title: string;
  body: string;
  link?: string;
  dedupeKey?: string;
}

// The caller owns the transaction, including rollback on a booking conflict.
export async function notify(client: Pick<PoolClient, 'query'>, notice: Notice) {
  const { userId, kind, title, body, link = '', dedupeKey } = notice;
  await client.query(
    `INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL DO NOTHING`,
    [userId, kind, title, body, link, dedupeKey ?? null, clock.now()],
  );
}
