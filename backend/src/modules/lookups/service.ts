import type { Pool } from 'pg';
import type { AuthUser, Core } from '../../app.js';
import { settings as defaults } from '../../db/seeds/base.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { hashPassword, temporaryPassword } from '../../lib/password.js';
import type { InstructorInput, setting } from './schemas.js';
import { clock } from '../../clock.js';

export async function courses(pool: Pool) {
  const { rows } = await pool.query(`
    SELECT id, code, name, vehicle_type AS "vehicleType", price_paise AS "pricePaise",
      priced_per_lesson AS "pricedPerLesson", lessons_included AS "lessonsIncluded",
      lesson_minutes AS "lessonMinutes", simulator_sessions AS "simulatorSessions",
      includes_pickup AS "includesPickup", includes_theory_classes AS "includesTheoryClasses",
      includes_road_signs_class AS "includesRoadSignsClass", includes_licence_help AS "includesLicenceHelp",
      for_licence_holders AS "forLicenceHolders"
    FROM courses ORDER BY id`);
  return rows;
}

export async function settings(pool: Pool) {
  const { rows } = await pool.query('SELECT key, value FROM settings ORDER BY key');
  return Object.fromEntries(rows.map(row => [row.key, row.value]));
}

export async function skills(pool: Pool, vehicleType?: string) {
  const { rows } = await pool.query(`
    SELECT id, name, vehicle_type AS "vehicleType", sort_order AS "sortOrder"
    FROM skills WHERE ($1::text IS NULL OR vehicle_type = $1)
    ORDER BY vehicle_type, sort_order, id`, [vehicleType]);
  return rows;
}

export async function instructors(pool: Pool, actor: AuthUser) {
  const owner = actor.role === 'owner';
  const privateFields = owner
    ? 'u.id AS "userId", u.email, u.phone, i.hourly_rate_paise AS "hourlyRatePaise", (i.is_active AND u.is_active) AS "isActive",'
    : '';
  const { rows } = await pool.query(`
    SELECT i.id, u.full_name AS "fullName", i.is_woman AS "isWoman",
      i.works_morning AS "worksMorning", i.works_evening AS "worksEvening", ${privateFields}
      EXISTS (SELECT 1 FROM instructor_absences a
              WHERE a.instructor_id = i.id AND a.starts_at <= $1 AND a.ends_at > $1) AS "absentNow"
    FROM instructors i JOIN users u ON u.id = i.user_id
    WHERE $2::boolean OR (i.is_active AND u.is_active) ORDER BY u.full_name, i.id`, [clock.now(), owner]);
  return rows;
}

export async function clockOffset(pool: Pool) {
  const { rows } = await pool.query("SELECT value FROM settings WHERE key = 'clock_offset_seconds'");
  return Number(rows[0]?.value ?? 0);
}

export async function priceCourse(pool: Pool, actor: AuthUser, id: number, pricePaise: number) {
  if (actor.role !== 'owner') throw forbidden();
  const result = await pool.query('UPDATE courses SET price_paise=$2 WHERE id=$1', [id, pricePaise]);
  if (!result.rowCount) throw notFound();
  return { id, pricePaise };
}

export async function updateSetting(db: Core['db'], actor: AuthUser, input: ReturnType<typeof setting>) {
  if (actor.role !== 'owner') throw forbidden();
  const { key, value } = input;
  const spec = defaults.find(item => item.key === key);
  if (!spec) throw badRequest('BAD_SETTING', 'Unknown setting.');
  return db.withTransaction(async client => {
    if (key === 'opening_time' || key === 'closing_time') {
      // The pair must stay ordered even if two owners are editing at once.
      await client.query('SELECT pg_advisory_xact_lock(73493220)');
      const { rows } = await client.query(
        "SELECT key, value FROM settings WHERE key IN ('opening_time','closing_time')");
      const hours = { opening_time: '06:00', closing_time: '20:00',
        ...Object.fromEntries(rows.map(row => [row.key, row.value])), [key]: value };
      if (hours.opening_time >= hours.closing_time) {
        throw badRequest('BAD_SETTING', 'The school must close after it opens.');
      }
    }
    await client.query(`
      INSERT INTO settings (key, value, description) VALUES ($1,$2::jsonb,$3)
      ON CONFLICT (key) DO UPDATE SET value=excluded.value, is_sample=false`,
    [key, JSON.stringify(value), spec.description]);
    return input;
  });
}

function mapInstructorError(error: unknown): never {
  if (error && typeof error === 'object' && 'constraint' in error && error.constraint === 'users_email_key') {
    throw conflict('EMAIL_IN_USE', 'This email is already in use.');
  }
  throw error;
}

export async function addInstructor(db: Core['db'], actor: AuthUser, input: InstructorInput) {
  if (actor.role !== 'owner') throw forbidden();
  const password = temporaryPassword();
  const hash = await hashPassword(password);
  const active = input.isActive ?? true;
  return db.withTransaction(async client => {
    const { rows: [user] } = await client.query(`
      INSERT INTO users (full_name, email, phone, password_hash, role, is_active, created_at)
      VALUES ($1,$2,$3,$4,'instructor',$5,$6) RETURNING id`,
    [input.fullName, input.email, input.phone ?? '', hash, active, clock.now()]);
    const { rows: [instructor] } = await client.query(`
      INSERT INTO instructors (user_id, is_woman, works_morning, works_evening, hourly_rate_paise, is_active)
      VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
    [user.id, input.isWoman, input.worksMorning, input.worksEvening, input.hourlyRatePaise, active]);
    return { id: instructor.id, userId: user.id, temporaryPassword: password };
  }).catch(mapInstructorError);
}

export async function editInstructor(db: Core['db'], actor: AuthUser, id: number, input: Partial<InstructorInput>) {
  if (actor.role !== 'owner') throw forbidden();
  return db.withTransaction(async client => {
    const { rows: [current] } = await client.query(
      'SELECT user_id, works_morning, works_evening FROM instructors WHERE id=$1 FOR UPDATE', [id]);
    if (!current) throw notFound();
    const morning = input.worksMorning ?? current.works_morning;
    const evening = input.worksEvening ?? current.works_evening;
    if (!morning && !evening) throw badRequest('INVALID_SHIFT', 'Choose at least one shift.');
    if (input.isActive === false) {
      const booked = await client.query(
        "SELECT FROM lessons WHERE instructor_id=$1 AND status='booked' LIMIT 1", [id]);
      if (booked.rowCount) throw conflict('ACTIVE_BOOKINGS', 'Move or cancel the instructor’s booked lessons first.');
    }
    const user = await client.query(`
      UPDATE users SET full_name=coalesce($2,full_name), email=coalesce($3,email),
        phone=coalesce($4,phone), is_active=coalesce($5,is_active)
      WHERE id=$1 AND role='instructor'`,
    [current.user_id, input.fullName, input.email, input.phone, input.isActive]);
    if (!user.rowCount) throw notFound();
    await client.query(`
      UPDATE instructors SET is_woman=coalesce($2,is_woman), works_morning=$3, works_evening=$4,
        hourly_rate_paise=coalesce($5,hourly_rate_paise), is_active=coalesce($6,is_active)
      WHERE id=$1`, [id, input.isWoman, morning, evening, input.hourlyRatePaise, input.isActive]);
    return { id, userId: current.user_id };
  }).catch(mapInstructorError);
}
