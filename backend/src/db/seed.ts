import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clock } from '../clock.js';
import { hashPassword } from '../lib/password.js';
import { pool, withTransaction } from './pool.js';
import { courses, settings, skills } from './seeds/base.js';
import { seedScenes12 } from './seeds/scenes12.js';
import { seedScenes35 } from './seeds/scenes35.js';

export interface SeedOptions {
  reset?: boolean;
  demoNow?: string;
}

const seedLockKey = 73493219;
const demoNowPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function clockOffsetSeconds(demoNow?: string): number {
  if (!demoNow) return 0;
  const targetMs = Date.parse(demoNow);
  if (!demoNowPattern.test(demoNow) || !Number.isFinite(targetMs)) {
    throw new Error('--demo-now must be an ISO timestamp with a timezone.');
  }
  clock.setOffsetSeconds(0);
  const seconds = Math.round((targetMs - clock.now().getTime()) / 1000);
  if (!Number.isSafeInteger(seconds)) throw new RangeError('Demo clock offset is too large.');
  return seconds;
}

async function resetTables(client: import('pg').PoolClient): Promise<void> {
  await client.query(`
    TRUNCATE TABLE
      settings, users, instructors, instructor_absences, vehicles, vehicle_unavailability,
      vehicle_services, vehicle_fuel, courses, learners, learner_parents, enquiries,
      files, vehicle_papers, enrolments, learner_licences, driving_tests, lessons,
      reservations, skills, lesson_skill_ratings, course_sessions, quiz_questions,
      quiz_attempts, reviews, fines, invoices, invoice_lines, payments, notifications
    RESTART IDENTITY CASCADE
  `);
  await client.query('ALTER SEQUENCE learner_code_seq RESTART WITH 1');
  await client.query('ALTER SEQUENCE invoice_no_seq RESTART WITH 1');
  await client.query('ALTER SEQUENCE receipt_no_seq RESTART WITH 1');
}

export async function seed({ reset = false, demoNow }: SeedOptions = {}): Promise<boolean> {
  if (reset && process.env.ALLOW_SEED_RESET !== 'true') {
    throw new Error('Set ALLOW_SEED_RESET=true to allow --reset.');
  }
  const offsetSeconds = clockOffsetSeconds(demoNow);

  return withTransaction(async (client) => {
    await client.query('SELECT pg_advisory_xact_lock($1)', [seedLockKey]);
    const existing = await client.query('SELECT 1 FROM users LIMIT 1');
    if (existing.rowCount && !reset) return false;
    if (reset) await resetTables(client);

    const demoPassword = process.env.DEMO_PASSWORD;
    if (!demoPassword?.trim()) throw new Error('Set DEMO_PASSWORD before seeding.');
    const passwordHash = await hashPassword(demoPassword);
    clock.setOffsetSeconds(offsetSeconds);
    const seededAt = clock.now();

    for (const entry of settings) {
      await client.query(
        'INSERT INTO settings (key, value, is_sample, description) VALUES ($1, $2::jsonb, $3, $4)',
        [entry.key, JSON.stringify(entry.value), entry.isSample, entry.description],
      );
    }
    await client.query(
      'INSERT INTO settings (key, value, is_sample, description) VALUES ($1, $2::jsonb, $3, $4)',
      ['clock_offset_seconds', JSON.stringify(offsetSeconds), false, 'Demo clock offset from real time, in seconds.'],
    );

    for (const course of courses) {
      await client.query(`
        INSERT INTO courses (
          code, name, vehicle_type, price_paise, priced_per_lesson, lessons_included,
          lesson_minutes, simulator_sessions, includes_pickup, includes_theory_classes,
          includes_road_signs_class, includes_licence_help, for_licence_holders
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      `, [
        course.code, course.name, course.vehicleType, course.pricePaise,
        course.pricedPerLesson, course.lessonsIncluded, course.lessonMinutes,
        course.simulatorSessions, course.includesPickup, course.includesTheoryClasses,
        course.includesRoadSignsClass, course.includesLicenceHelp, course.forLicenceHolders,
      ]);
    }

    for (const role of ['owner', 'office', 'learner', 'parent'] as const) {
      await client.query(`
        INSERT INTO users (email, password_hash, full_name, phone, role, created_at)
        VALUES ($1, $2, $3, $4, $5, $6)
      `, [`${role}@firstgear.demo`, passwordHash, `Demo ${role}`, '0000000000', role, seededAt]);
    }

    for (let number = 1; number <= 10; number += 1) {
      const user = await client.query<{ id: number }>(`
        INSERT INTO users (email, password_hash, full_name, phone, role, created_at)
        VALUES ($1, $2, $3, $4, 'instructor', $5) RETURNING id
      `, [`instructor${number}@firstgear.demo`, passwordHash, `Demo Instructor ${number}`,
        `0000001${String(number).padStart(3, '0')}`, seededAt]);
      await client.query(`
        INSERT INTO instructors (user_id, is_woman, works_morning, works_evening, hourly_rate_paise)
        VALUES ($1, $2, $3, $4, $5)
      `, [user.rows[0].id, [2, 5, 8].includes(number), number <= 6, number >= 6, 30000]);
    }

    for (const [vehicleType, prefix, count] of [
      ['car', 'Car', 12], ['scooter', 'Scooter', 6],
    ] as const) {
      for (let number = 1; number <= count; number += 1) {
        await client.query(
          'INSERT INTO vehicles (label, plate, vehicle_type) VALUES ($1, $2, $3)',
          [`${prefix} ${number}`, `DEMO-${prefix.toUpperCase()}-${String(number).padStart(2, '0')}`, vehicleType],
        );
      }
    }

    for (const skill of skills) {
      await client.query(
        'INSERT INTO skills (vehicle_type, name, sort_order) VALUES ($1, $2, $3)',
        [skill.vehicleType, skill.name, skill.sortOrder],
      );
    }
    await seedScenes12(client, seededAt, passwordHash);
    await seedScenes35(client, seededAt);
    return true;
  });
}

function cliOptions(args: string[]): SeedOptions {
  const options: SeedOptions = {};
  for (const arg of args) {
    if (arg === '--reset') options.reset = true;
    else if (arg.startsWith('--demo-now=')) options.demoNow = arg.slice('--demo-now='.length);
    else throw new Error(`Unknown seed option: ${arg}`);
  }
  return options;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let options: SeedOptions;
  try {
    options = cliOptions(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Invalid seed options.');
    process.exitCode = 1;
    options = {};
  }
  if (!process.exitCode) {
    seed(options)
      .then((created) => console.info(created ? 'Demo data seeded.' : 'Seed skipped: users already exist.'))
      .catch((error: unknown) => {
        console.error('Seed failed:', error instanceof Error ? error.message : 'Unknown error');
        process.exitCode = 1;
      })
      .finally(() => pool.end());
  } else {
    void pool.end();
  }
}
