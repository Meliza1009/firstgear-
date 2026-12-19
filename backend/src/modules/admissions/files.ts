import type { PoolClient } from 'pg';
import type { AuthUser } from '../../app.js';
import { clock } from '../../clock.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { isoIst } from '../../lib/time.js';
import type { Upload } from './schemas.js';
import { type Admissions, checkAccess, getLearner } from './service.js';

export const maxFileSize = 2 * 1024 * 1024;

const headers = new Map([
  ['image/jpeg', Buffer.from('ffd8ff', 'hex')],
  ['image/png', Buffer.from('89504e470d0a1a0a', 'hex')],
  ['application/pdf', Buffer.from('%PDF-')],
]);

export function validateFile(mimeType: string, data: unknown): asserts data is Buffer {
  const header = headers.get(mimeType);
  if (!header || !Buffer.isBuffer(data) || !data.subarray(0, header.length).equals(header)) {
    throw badRequest('FILE_TYPE', 'Choose a JPEG, PNG or PDF matching the specified file type.');
  }
  if (data.length > maxFileSize) throw new HttpError(413, 'FILE_TOO_LARGE', 'The file exceeds 2 MB.');
}

const fileInfo = 'id, kind, filename, size_bytes AS "sizeBytes"';

async function saveFile(client: PoolClient, actor: AuthUser, learnerId: number,
  kind: Upload['kind'] | 'signature', filename: string, mime: string, data: Buffer, at: Date) {
  // Only proof kinds participate in the partial unique index. Photos and signatures each get a row.
  const { rows } = await client.query(`INSERT INTO files
    (learner_id, kind, filename, mime_type, size_bytes, content, uploaded_by, uploaded_at)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
    ON CONFLICT (learner_id, kind) WHERE kind IN ('id_proof', 'address_proof') DO UPDATE SET
      filename = excluded.filename, mime_type = excluded.mime_type, size_bytes = excluded.size_bytes,
      content = excluded.content, uploaded_by = excluded.uploaded_by, uploaded_at = excluded.uploaded_at
    RETURNING ${fileInfo}`, [learnerId, kind, filename, mime, data.length, data, actor.id, at]);
  return rows[0];
}

export async function uploadFile({ db }: Admissions, actor: AuthUser, learnerId: number,
  input: Upload, mime: string, data: unknown) {
  checkAccess(actor, learnerId);
  validateFile(mime, data);
  return db.withTransaction(async client => {
    await getLearner(client, learnerId);
    return saveFile(client, actor, learnerId, input.kind, input.filename, mime, data, clock.now());
  });
}

export async function listFiles({ db }: Admissions, actor: AuthUser, learnerId: number) {
  checkAccess(actor, learnerId);
  await getLearner(db.pool, learnerId);
  const { rows } = await db.pool.query(`SELECT ${fileInfo} FROM files WHERE learner_id = $1
    ORDER BY uploaded_at DESC, id DESC`, [learnerId]);
  return rows;
}

export async function downloadFile({ db }: Admissions, actor: AuthUser, fileId: number) {
  const { rows } = await db.pool.query(`SELECT learner_id, filename, mime_type, content
    FROM files WHERE id = $1 AND learner_id IS NOT NULL`, [fileId]);
  if (!rows.length) throw notFound();
  checkAccess(actor, rows[0].learner_id);
  return rows[0];
}

export function sign({ db }: Admissions, actor: AuthUser, enrolmentId: number, png: Buffer) {
  if (actor.role !== 'learner') throw forbidden();
  return db.withTransaction(async client => {
    const { rows } = await client.query(
      'SELECT learner_id, signed_at FROM enrolments WHERE id = $1 FOR UPDATE', [enrolmentId]);
    if (!rows.length) throw notFound();
    const row = rows[0];
    checkAccess(actor, row.learner_id);
    if (row.signed_at) throw conflict('ALREADY_SIGNED', 'This form has already been signed.');
    validateFile('image/png', png);
    const at = clock.now();
    const file = await saveFile(client, actor, row.learner_id, 'signature', 'signature.png', 'image/png', png, at);
    await client.query('UPDATE enrolments SET signature_file_id = $2, signed_at = $3 WHERE id = $1',
      [enrolmentId, file.id, at]);
    return { signedAt: isoIst(at) };
  });
}
