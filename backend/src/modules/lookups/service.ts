import type { Pool } from 'pg';
import type { AuthUser } from '../../app.js';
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
  const { rows } = await pool.query(`
    SELECT i.id, u.full_name AS "fullName", i.is_woman AS "isWoman",
      i.works_morning AS "worksMorning", i.works_evening AS "worksEvening",
      CASE WHEN $2 THEN i.hourly_rate_paise END AS "hourlyRatePaise",
      EXISTS (SELECT 1 FROM instructor_absences a
              WHERE a.instructor_id = i.id AND a.starts_at <= $1 AND a.ends_at > $1) AS "absentNow"
    FROM instructors i JOIN users u ON u.id = i.user_id
    WHERE i.is_active AND u.is_active ORDER BY u.full_name, i.id`, [clock.now(), actor.role === 'owner']);
  return actor.role === 'owner' ? rows : rows.map(({ hourlyRatePaise, ...instructor }) => instructor);
}

export async function clockOffset(pool: Pool) {
  const { rows } = await pool.query("SELECT value FROM settings WHERE key = 'clock_offset_seconds'");
  return Number(rows[0]?.value ?? 0);
}
