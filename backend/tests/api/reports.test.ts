import '../setup.js';
import { randomUUID } from 'node:crypto';
import { seed } from '../../src/db/seed.js';
import { expected, rehearsalTime } from '../../src/db/seeds/expected.js';
import { afterAll, afterEach, beforeEach, expect, it, vi } from 'vitest';
import { api, closeDatabase, createUser, resetDatabase } from '../helpers.js';
import { operationsFixture } from '../operations.js';
import { clock } from '../../src/clock.js';
import { pool } from '../../src/db/pool.js';
import { learnerHistory, lessonCounts } from '../../src/db/records.js';
import { instantFromIst } from '../../src/lib/time.js';

beforeEach(resetDatabase);
afterEach(() => clock.setTestNow(null));
afterAll(closeDatabase);

const today = '2026-12-24'; // Thursday, with Monday the 21st in the same month.
const url = '/api/reports/owner';

async function school() {
  const { learners: [learner], instructors: [teacher], cars: [car], courseId } =
    await operationsFixture({ cars: 1, instructors: 1, learners: 1 });
  clock.setTestNow(instantFromIst(today, 12 * 60));
  const owner = await createUser('owner');
  return { learner, teacher, car, courseId, owner };
}

it('A1/A23 allows only the owner and returns null rates for an empty period', async () => {
  const owner = await createUser('owner');
  const office = await createUser('office');
  for (const path of [url, url + '.csv']) {
    await api().get(path).query({ period: 'week' }).expect(401);
    await api().get(path).query({ period: 'week' }).set('Authorization', office.auth).expect(403);
    await api().get(path).query({ period: 'year' }).set('Authorization', owner.auth).expect(400);
  }
  const { body } = await api().get(url).query({ period: 'today' }).set('Authorization', owner.auth).expect(200);
  expect(body).toMatchObject({
    outstandingPaise: 0, collected: { cash: 0, card: 0, upi: 0 },
    firstTryPassRate: { passed: 0, attempts: 0, rate: null },
    enquiryConversion: { enrolled: 0, enquiries: 0, rate: null },
  });
});

it('A23/A24 separates billing from collections, uses Pune boundaries and exports totals without identities', async () => {
  const { learner, courseId, car, owner } = await school();
  const { rows: [oldBill, bill] } = await pool.query(`
    INSERT INTO invoices (learner_id, enrolment_id, issued_on, created_at) VALUES
      ($1, $2, '2026-12-20', '2026-12-20 18:00+05:30'), ($1, $2, $3, $4) RETURNING id`,
  [learner.id, learner.enrolmentId, today, clock.now()]);
  await pool.query(`
    INSERT INTO invoice_lines (invoice_id, category, description, amount_paise, course_id) VALUES
      ($1, 'extra_lesson', 'Additional lesson', 30000, $3),
      ($2, 'course_fee', 'Course', 100000, $3),
      ($2, 'gst', 'GST', 18000, NULL),
      ($2, 'government_fee', 'Registration', 20000, NULL)`, [oldBill.id, bill.id, courseId]);
  await pool.query(`
    INSERT INTO payments (invoice_id, amount_paise, method, client_ref, received_at) VALUES
      ($1, 2000, 'cash', 'sun', '2026-12-20 23:59+05:30'),
      ($1, 3000, 'upi', 'mon', '2026-12-21 00:00+05:30'),
      ($1, 4000, 'card', 'thu', '2026-12-24 00:01+05:30'),
      ($1, 5000, 'upi', 'later', '2026-12-24 12:01+05:30')`, [oldBill.id]);
  await pool.query(`
    WITH leads AS (
      INSERT INTO enquiries (learner_id, source, vehicle_type, created_at) VALUES
        ($1, 'call', 'car', $3), ($1, 'walk_in', 'car', $3) RETURNING id
    )
    UPDATE enrolments SET enquiry_id = (SELECT min(id) FROM leads) WHERE id = $2`,
  [learner.id, learner.enrolmentId, instantFromIst('2026-12-21', 60)]);
  await pool.query(`
    INSERT INTO vehicle_services (vehicle_id, service_date, description, cost_paise, created_at)
    VALUES ($1, $2, 'Oil change', 25000, $3)`, [car.id, today, clock.now()]);
  await pool.query(`
    INSERT INTO vehicle_fuel (vehicle_id, fuel_date, cost_paise, created_at)
    VALUES ($1, $2, 12000, $3), ($1, $2, 7000, $3)`, [car.id, today, clock.now()]);
  await pool.query(`
    INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at, ends_at, created_at)
    VALUES ($1, 'garage', $2::timestamptz, $2::timestamptz + interval '1 hour', $2), ($1, 'breakdown', $3, NULL, $3)`,
  [car.id, instantFromIst('2026-12-21', 480), clock.now()]);

  // The newer bill is wholly unpaid. The older one has received 9,000 paise as of noon.
  for (const [period, from, cash, upi, extra] of [
    ['today', today, 0, 0, 0],
    ['week', '2026-12-21', 0, 3000, 0],
    ['month', '2026-12-01', 2000, 3000, 30000],
  ] as const) {
    const { body } = await api().get(url).query({ period }).set('Authorization', owner.auth).expect(200);
    expect(body).toMatchObject({
      period, from, to: today, outstandingPaise: 159000,
      collected: { cash, upi, card: 4000 },
      income: {
        bySource: { course_fee: 100000, extra_lesson: extra, licence_service: 0, refresher: 0 },
        byCourse: [{ courseId, name: 'Car + Licence', amountPaise: 100000 + extra }],
        gstPaise: 18000, governmentFeesPaise: 20000,
      },
      vehicles: [{ vehicleId: car.id, servicePaise: 25000, fuelPaise: 19000, totalPaise: 44000, breakdowns: 1 }],
      enquiryConversion: period === 'today'
        ? { enrolled: 0, enquiries: 0, rate: null }
        : { enrolled: 1, enquiries: 2, rate: 0.5 },
    });
  }
  const csv = await api().get(url + '.csv').query({ period: 'week' }).set('Authorization', owner.auth)
    .expect(200).expect('Content-Type', /text\/csv/);
  expect(csv.text).toContain('159000');
  expect(csv.text).not.toMatch(/Test learner 1|Test instructor 1|0000000001|@firstgear\.demo|INV-000001/);
});

it('counts used and reserved lessons separately and rounds historical pay once per completion', async () => {
  const { learner, teacher, car, owner } = await school();
  await pool.query('UPDATE enrolments SET extra_lessons = 1 WHERE id = $1', [learner.enrolmentId]);
  await pool.query(`
    INSERT INTO lessons (learner_id, enrolment_id, instructor_id, vehicle_id, kind, starts_at, ends_at,
                         status, actual_minutes, pay_rate_paise, completed_at, cancelled_at, cancelled_by, created_at)
    SELECT $1, $2, $3, $4, 'course', start_at, start_at + interval '45 minutes', status,
           CASE WHEN status = 'completed' THEN 30 END, CASE WHEN status = 'completed' THEN 30001 END,
           CASE WHEN status = 'completed' THEN start_at + interval '30 minutes' END,
           CASE WHEN status LIKE 'cancelled%' THEN start_at - interval '1 hour' END,
           CASE status WHEN 'cancelled' THEN 'school' WHEN 'cancelled_late' THEN 'learner' END, $5
    FROM (
      SELECT status, $5::timestamptz + n * interval '1 hour' AS start_at
      FROM unnest(ARRAY['completed','completed','cancelled','no_show','cancelled_late','booked'])
        WITH ORDINALITY AS states(status, n)
    ) AS times`, [learner.id, learner.enrolmentId, teacher.id, car.id, instantFromIst(today, 390)]);

  expect(await lessonCounts(pool, learner.enrolmentId)).toEqual({ entitled: 21, counted: 4, left: 17, bookable: 16 });
  const history = await learnerHistory(pool, learner.id);
  expect(history).toContainEqual({ at: expect.any(Date), type: 'enrolment', text: expect.any(String) });
  expect(history.filter(row => row.type === 'lesson')).toHaveLength(6);
  expect(history[0].at).toEqual(instantFromIst(today, 750));
  const { body } = await api().get(url).query({ period: 'today' }).set('Authorization', owner.auth).expect(200);
  // Each half hour rounds to 15,001 paise, using the rate on the lesson even if the rate has changed.
  expect(body.instructorPay).toMatchObject([{ instructorId: teacher.id, minutes: 60, payPaise: 30002 }]);
});

it('A14 counts the first recorded outcome once, even when a later attempt passed', async () => {
  const { learner, owner } = await school();
  await pool.query(`
    WITH licence AS (
      INSERT INTO learner_licences (learner_id, vehicle_type, issued_on, created_at)
      VALUES ($1, 'car', '2026-11-01', '2026-11-01 12:00+05:30') RETURNING id
    )
    INSERT INTO driving_tests (learner_id, enrolment_id, licence_id, starts_at, ends_at, attempt_no,
                               outcome, outcome_recorded_at, created_at)
    SELECT $1, $2, licence.id, scheduled, scheduled + interval '2 hours', attempt, outcome, recorded, scheduled
    FROM licence CROSS JOIN (VALUES
      (1, 'failed', '2026-12-20 14:00+05:30'::timestamptz, '2026-12-21 09:00+05:30'::timestamptz),
      (2, 'passed', '2026-12-24 08:00+05:30'::timestamptz, '2026-12-24 10:00+05:30'::timestamptz)
    ) AS results(attempt, outcome, scheduled, recorded)`, [learner.id, learner.enrolmentId]);

  const week = await api().get(url).query({ period: 'week' }).set('Authorization', owner.auth).expect(200);
  expect(week.body.firstTryPassRate).toEqual({ passed: 0, attempts: 1, rate: 0 });
  const day = await api().get(url).query({ period: 'today' }).set('Authorization', owner.auth).expect(200);
  expect(day.body.firstTryPassRate).toEqual({ passed: 0, attempts: 0, rate: null });
});

it('A23 reconciles day, week and month against the seeded demo on Monday morning', async () => {
  clock.setTestNow(new Date(rehearsalTime));
  vi.stubEnv('DEMO_PASSWORD', randomUUID());
  try {
    expect(await seed()).toBe(true);
    expect(await seed()).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }

  const owner = await createUser('owner');
  for (const period of ['today', 'week', 'month'] as const) {
    const { body } = await api().get(url).query({ period }).set('Authorization', owner.auth).expect(200);
    const { totalFuelPaise, totalServicePaise, breakdowns, instructorMinutes, instructorPayPaise, ...summary } = expected[period];
    expect(body).toMatchObject(summary);
    const total = (rows: Record<string, number>[], key: string) => rows.reduce((sum, row) => sum + row[key], 0);
    expect(total(body.vehicles, 'fuelPaise')).toEqual(totalFuelPaise);
    expect(total(body.vehicles, 'servicePaise')).toEqual(totalServicePaise);
    expect(total(body.vehicles, 'breakdowns')).toEqual(breakdowns);
    expect(total(body.instructorPay, 'minutes')).toEqual(instructorMinutes);
    expect(total(body.instructorPay, 'payPaise')).toEqual(instructorPayPaise);
    expect(total(body.income.byCourse, 'amountPaise')).toEqual(
      Object.values(summary.income.bySource).reduce<number>((sum, amount) => sum + amount, 0),
    );
  }
});

it('seeds one school after 7 am with consistent lesson history, quiz scores and Car 7 bookings', async () => {
  clock.setTestNow(instantFromIst('2026-12-21', 630));
  vi.stubEnv('DEMO_PASSWORD', randomUUID());
  try {
    expect(await seed()).toBe(true);
  } finally {
    vi.unstubAllEnvs();
  }

  const { rows: [primary] } = await pool.query(`
    SELECT l.id, e.id AS enrolment FROM learners l JOIN enrolments e ON e.learner_id=l.id
    WHERE l.email='learner@firstgear.demo'`);
  expect(await lessonCounts(pool, primary.enrolment)).toEqual({ entitled: 20, counted: 11, left: 9, bookable: 7 });
  const history = await learnerHistory(pool, primary.id);
  expect(history.map(event => event.type)).toEqual(expect.arrayContaining(['document', 'practice_test', 'session', 'invoice', 'payment']));

  const { rows: bookings } = await pool.query(`
    SELECT to_char(l.starts_at AT TIME ZONE 'Asia/Kolkata', 'HH24:MI') AS start
    FROM lessons l JOIN vehicles v ON v.id=l.vehicle_id
    WHERE v.label='Car 7' AND l.status='booked'
      AND (l.starts_at AT TIME ZONE 'Asia/Kolkata')::date='2026-12-22'
    ORDER BY l.starts_at`);
  expect(bookings.map(row => row.start)).toEqual(['06:15', '08:15', '10:00', '11:15']);

  const { rows: scores } = await pool.query(`
    SELECT a.score, count(*) FILTER (WHERE (choice->>'option')::int=q.correct_option) AS graded
    FROM quiz_attempts a CROSS JOIN LATERAL jsonb_array_elements(a.answers) choice
    JOIN quiz_questions q ON q.id=(choice->>'questionId')::int
    GROUP BY a.id`);
  expect(scores.length).toBeGreaterThan(0);
  for (const score of scores) expect(score.graded).toBe(score.score);
});
