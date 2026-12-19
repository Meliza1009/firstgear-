import { api, createUser } from './helpers.js';
import { clock } from '../src/clock.js';
import { pool } from '../src/db/pool.js';
import { signToken } from '../src/lib/jwt.js';
import { hashPassword, temporaryPassword } from '../src/lib/password.js';

type Auth = { Authorization: string };
interface Person {
  id: number;
  userId: number;
  auth: Auth;
}

interface FixtureOptions {
  cars?: number;
  instructors?: number;
  learners?: number;
  lessonsPurchased?: number;
}

// Call after resetDatabase(). Give every learner a distinct login and enrolment.
export async function operationsFixture({
  cars = 2, instructors = 2, learners = 2, lessonsPurchased = 20,
}: FixtureOptions = {}) {
  clock.setTestNow(new Date('2026-12-21T06:00:00+05:30'));
  const now = clock.now();
  const office = await createUser('office');
  const hash = await hashPassword(temporaryPassword());

  const settings = {
    opening_time: '06:00', closing_time: '20:00', slot_step_minutes: 15,
    morning_shift: { start: '06:00', end: '13:00' },
    evening_shift: { start: '13:00', end: '20:00' },
    late_cancel_hours: 3, extra_lesson_price_paise: 45000,
    gst_rate_bp: 1800, prices_include_gst: true,
    vehicle_reminder_days: 14, licence_reminder_days: 30,
  };
  await pool.query(
    `INSERT INTO settings (key, value, description)
     SELECT key, value, 'Test setting' FROM jsonb_each($1::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    [settings],
  );
  const { rows: [course] } = await pool.query<{ id: number }>(
    `INSERT INTO courses (code, name, vehicle_type, price_paise, lessons_included,
                          lesson_minutes, includes_pickup, includes_licence_help)
     VALUES ('car_test', 'Car + Licence', 'car', 1050000, 20, 45, true, true) RETURNING id`,
  );

  const vehicles: { id: number; label: string }[] = [];
  for (let i = 1; i <= cars; i++) {
    const { rows: [vehicle] } = await pool.query<{ id: number; label: string }>(
      `INSERT INTO vehicles (label, plate, vehicle_type) VALUES ($1, $2, 'car') RETURNING id, label`,
      [`Car ${i}`, `TEST-CAR-${i}`],
    );
    vehicles.push(vehicle);
  }

  async function user(role: 'instructor' | 'learner', i: number) {
    const { rows: [{ id: userId }] } = await pool.query<{ id: number }>(
      `INSERT INTO users (full_name, email, password_hash, role, created_at)
       VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [`Test ${role} ${i}`, `${role}${i}@firstgear.demo`, hash, role, now],
    );
    return { userId, auth: { Authorization: `Bearer ${signToken(userId, role)}` } };
  }

  const teachers: Person[] = [];
  for (let i = 1; i <= instructors; i++) {
    const login = await user('instructor', i);
    const { rows: [{ id }] } = await pool.query<{ id: number }>(
      `INSERT INTO instructors (user_id, is_woman, works_morning, works_evening, hourly_rate_paise)
       VALUES ($1, $2, true, true, 30000) RETURNING id`, [login.userId, i === 1],
    );
    teachers.push({ ...login, id });
  }

  const students: (Person & { enrolmentId: number })[] = [];
  for (let i = 1; i <= learners; i++) {
    const login = await user('learner', i);
    const { rows: [{ id }] } = await pool.query<{ id: number }>(
      `INSERT INTO learners (user_id, full_name, email, phone, created_at)
       SELECT id, full_name, email, $2, $3 FROM users WHERE id = $1 RETURNING id`,
      [login.userId, String(i).padStart(10, '0'), now],
    );
    const { rows: [enrolment] } = await pool.query<{ id: number }>(
      `INSERT INTO enrolments (learner_id, course_id, vehicle_type, lessons_purchased,
                               form_text, enrolled_at, created_by)
       VALUES ($1, $2, 'car', $3, 'Test form', $4, $5) RETURNING id`,
      [id, course.id, lessonsPurchased, now, office.id],
    );
    students.push({ ...login, id, enrolmentId: enrolment.id });
  }
  return { office, cars: vehicles, instructors: teachers, learners: students, courseId: course.id };
}

export function bookLesson(auth: Auth, enrolmentId: number, startsAt: string, confirmExtra?: boolean) {
  return api().post('/api/lessons').set(auth).send({ enrolmentId, startsAt, confirmExtra });
}
