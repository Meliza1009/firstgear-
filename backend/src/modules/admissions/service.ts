import type { Pool, PoolClient } from 'pg';
import type { AuthUser, Core } from '../../app.js';
import { clock } from '../../clock.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { isoIst } from '../../lib/time.js';
import type { EditLearner, Enquiry } from './schemas.js';

export type Admissions = Pick<Core, 'db' | 'auth' | 'password' | 'records' | 'invoice'>;

export function checkAccess(actor: AuthUser, learnerId: number) {
  if (actor.role === 'owner' || actor.role === 'office') return;
  if (actor.role !== 'learner' || actor.learnerId !== learnerId) throw forbidden();
}

export function mapEmailConflict(error: unknown): never {
  if (error && typeof error === 'object' && 'constraint' in error && error.constraint === 'users_email_key') {
    throw conflict('EMAIL_IN_USE', 'That email is already in use.');
  }
  throw error;
}

const learnerColumns = `id, learner_code AS "learnerCode", full_name AS "fullName",
  phone, email, date_of_birth AS "dateOfBirth", address`;

export async function getLearner(db: Pool | PoolClient, id: number, lock = false) {
  const { rows } = await db.query(`SELECT ${learnerColumns}, user_id AS "userId"
    FROM learners WHERE id = $1 ${lock ? 'FOR UPDATE' : ''}`, [id]);
  if (!rows.length) throw notFound();
  return rows[0];
}

const enquirySelect = `SELECT e.id, e.learner_id AS "learnerId", e.source, e.status,
  e.vehicle_type AS "vehicleType", e.course_id AS "courseId",
  e.has_learner_licence AS "hasLearnerLicence", e.wants_trial AS "wantsTrial",
  e.pickup_address AS "pickupAddress", e.pickup_time_note AS "pickupTimeNote",
  e.enquirer_name AS "enquirerName", e.enquirer_phone AS "enquirerPhone",
  e.notes, e.created_at AS "createdAt", row_to_json(l) AS learner
  FROM enquiries e JOIN (SELECT ${learnerColumns} FROM learners) l ON l.id = e.learner_id`;

function formatEnquiry(row: { createdAt: Date }) {
  return { ...row, createdAt: isoIst(row.createdAt) };
}

export function createEnquiry({ db }: Admissions, actor: AuthUser, input: Enquiry) {
  return db.withTransaction(async client => {
    const now = clock.now();
    if (input.courseId) {
      const course = await client.query(`SELECT id FROM courses WHERE id = $1
        AND (vehicle_type IS NULL OR vehicle_type = $2)`, [input.courseId, input.vehicleType]);
      if (!course.rowCount) throw badRequest('BAD_COURSE', 'Choose a course for this vehicle type.');
    }
    let learnerId = input.learnerId;
    if (input.learner) {
      const person = input.learner;
      const { rows } = await client.query(`INSERT INTO learners
        (full_name, phone, email, date_of_birth, address, created_at)
        VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
      [person.fullName, person.phone, person.email ?? '', person.dateOfBirth, person.address ?? '', now]);
      learnerId = rows[0].id;
    } else {
      await getLearner(client, learnerId!);
    }

    const result = await client.query(`INSERT INTO enquiries
      (learner_id, source, vehicle_type, course_id, has_learner_licence, wants_trial,
       pickup_address, pickup_time_note, enquirer_name, enquirer_phone, notes, created_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING id`,
    [learnerId, input.source, input.vehicleType, input.courseId, input.hasLearnerLicence,
      input.wantsTrial, input.pickupAddress ?? '', input.pickupTimeNote ?? '', input.enquirerName ?? '',
      input.enquirerPhone ?? '', input.notes ?? '', actor.id, now]);
    const { rows } = await client.query(`${enquirySelect} WHERE e.id = $1`, [result.rows[0].id]);
    return formatEnquiry(rows[0]);
  });
}

export async function listEnquiries({ db }: Admissions, status?: string) {
  const { rows } = await db.pool.query(`${enquirySelect}
    WHERE ($1::text IS NULL OR e.status = $1) ORDER BY e.created_at, e.id`, [status]);
  return rows.map(formatEnquiry);
}

export async function lockEnquiry(client: PoolClient, id: number) {
  const { rows } = await client.query(
    'SELECT learner_id, status, pickup_address FROM enquiries WHERE id = $1 FOR UPDATE', [id]);
  if (!rows.length) throw notFound();
  if (rows[0].status === 'enrolled') {
    const result = await client.query('SELECT id FROM enrolments WHERE enquiry_id = $1', [id]);
    throw conflict('ENQUIRY_ALREADY_ENROLLED', 'This enquiry has already been enrolled.', {
      enrolmentId: result.rows[0].id,
    });
  }
  return rows[0];
}

export function closeEnquiry({ db }: Admissions, id: number, notes?: string) {
  return db.withTransaction(async client => {
    await lockEnquiry(client, id);
    await client.query("UPDATE enquiries SET status = 'closed', notes = coalesce($2, notes) WHERE id = $1", [id, notes]);
    const { rows } = await client.query(`${enquirySelect} WHERE e.id = $1`, [id]);
    return formatEnquiry(rows[0]);
  });
}

export async function searchLearners({ db }: Admissions, query: string) {
  const { rows } = await db.pool.query(`SELECT id, learner_code AS "learnerCode", full_name AS "fullName", phone
    FROM learners WHERE strpos(lower(full_name), lower($1)) > 0 OR strpos(phone, $1) > 0
      OR strpos(lower(learner_code), lower($1)) > 0 ORDER BY full_name, id LIMIT 20`, [query]);
  return rows;
}

export async function learnerProfile({ db, records }: Admissions, actor: AuthUser, id: number) {
  checkAccess(actor, id);
  const { userId, ...profile } = await getLearner(db.pool, id);
  const { rows } = await db.pool.query(`SELECT e.id AS "enrolmentId", e.course_id AS "courseId",
    c.name, e.vehicle_type AS "vehicleType", e.status FROM enrolments e JOIN courses c ON c.id = e.course_id
    WHERE e.learner_id = $1 ORDER BY e.enrolled_at DESC, e.id DESC`, [id]);
  const courses = await Promise.all(rows.map(async row => ({
    ...row, counts: await records.lessonCounts(db.pool, row.enrolmentId),
  })));
  const balance = await db.pool.query(`SELECT
    (SELECT coalesce(sum(l.amount_paise), 0) FROM invoices i JOIN invoice_lines l ON i.id = l.invoice_id
      WHERE i.learner_id = $1)
    - (SELECT coalesce(sum(p.amount_paise), 0) FROM invoices i JOIN payments p ON i.id = p.invoice_id
      WHERE i.learner_id = $1) AS balance`, [id]);
  return { ...profile, courses, balancePaise: Number(balance.rows[0].balance) };
}

export async function learnerHistory({ db, records }: Admissions, actor: AuthUser, id: number) {
  if (actor.role !== 'owner' && actor.role !== 'office') throw forbidden();
  await getLearner(db.pool, id);
  const history = await records.learnerHistory(db.pool, id);
  return history.sort((a, b) => b.at.getTime() - a.at.getTime())
    .map(event => ({ ...event, at: isoIst(event.at) }));
}

export function editLearner({ db }: Admissions, id: number, input: EditLearner) {
  return db.withTransaction(async client => {
    const learner = await getLearner(client, id, true);
    const { rows } = await client.query(`UPDATE learners SET full_name = coalesce($2, full_name),
      phone = coalesce($3, phone), email = coalesce($4, email), date_of_birth = coalesce($5, date_of_birth),
      address = coalesce($6, address) WHERE id = $1 RETURNING ${learnerColumns}`,
    [id, input.fullName, input.phone, input.email, input.dateOfBirth, input.address]);
    if (learner.userId && (input.fullName || input.phone || input.email)) {
      await client.query(`UPDATE users SET full_name = coalesce($2, full_name),
        phone = coalesce($3, phone), email = coalesce($4, email) WHERE id = $1`,
      [learner.userId, input.fullName, input.phone, input.email]);
    }
    return rows[0];
  }).catch(mapEmailConflict);
}
