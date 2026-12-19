import type { PoolClient } from 'pg';
import type { AuthUser, Core, Reservations } from '../../app.js';
import { clock } from '../../clock.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { notify } from '../../lib/notify.js';
import { isoIst, istDate } from '../../lib/time.js';
import { balancePaise } from '../finance/service.js';
import { lockLearnerIfFree } from '../scheduling/resources.js';
import { checkTestDate, flags, rankCars, retestDates, selectCar, stage, unavailable } from './policy.js';
import type { Booking, Licence, Move, Outcome, Review } from './schemas.js';

type Licensing = Pick<Core, 'db' | 'auth' | 'reservations'>;
type Ranking = Parameters<Reservations['rankTestCars']>[1];

type TrackerRow = {
  learnerId: number;
  learnerName: string;
  learnerCode: string;
  enrolmentId: number;
  vehicleType: Licence['vehicleType'];
  documents: string[];
  llTestOn: string | null;
  licenceNumber: string | null;
  issuedOn: string | null;
  earliestTestOn: string | null;
  expiresOn: string | null;
  daysToExpiry: number | null;
  reminderDays: number;
  testId: number | null;
  attemptNo: number | null;
  startsAt: Date | null;
  endsAt: Date | null;
  vehicleId: number | null;
  needsReschedule: boolean | null;
  outcome: Outcome | 'scheduled' | null;
};

async function tracker({ db }: Licensing, learnerId: number | null) {
  const today = istDate(clock.now());
  // One row per learner. Prefer their newest active course, then the most recent completed one.
  const { rows } = await db.pool.query<TrackerRow>(`
    WITH tracked AS (
      SELECT DISTINCT ON (e.learner_id) e.*
      FROM enrolments e JOIN courses c ON c.id = e.course_id
      WHERE NOT c.for_licence_holders AND ($1::integer IS NULL OR e.learner_id = $1)
      ORDER BY e.learner_id, (e.status = 'active') DESC, e.enrolled_at DESC, e.id DESC
    )
    SELECT l.id AS "learnerId", l.full_name AS "learnerName", l.learner_code AS "learnerCode",
           e.id AS "enrolmentId", e.vehicle_type AS "vehicleType", e.ll_test_on AS "llTestOn",
           ARRAY(SELECT DISTINCT kind FROM files
                 WHERE learner_id = l.id AND kind IN ('id_proof', 'address_proof', 'photo')
                 ORDER BY kind) AS documents,
           ll.licence_number AS "licenceNumber", ll.issued_on AS "issuedOn",
           ll.earliest_test_on AS "earliestTestOn", ll.expires_on AS "expiresOn",
           ll.expires_on - $2::date AS "daysToExpiry",
           COALESCE((SELECT value::integer FROM settings WHERE key = 'licence_reminder_days'), 30) AS "reminderDays",
           t.id AS "testId", t.attempt_no AS "attemptNo", t.starts_at AS "startsAt", t.ends_at AS "endsAt",
           t.vehicle_id AS "vehicleId", t.outcome, t.needs_reschedule AS "needsReschedule"
    FROM tracked e JOIN learners l ON l.id = e.learner_id
    LEFT JOIN LATERAL (
      SELECT * FROM learner_licences
      WHERE learner_id = l.id AND vehicle_type = e.vehicle_type ORDER BY issued_on DESC LIMIT 1
    ) ll ON TRUE
    LEFT JOIN LATERAL (
      SELECT * FROM driving_tests WHERE enrolment_id = e.id
      ORDER BY (outcome = 'passed') DESC, attempt_no DESC LIMIT 1
    ) t ON TRUE
    ORDER BY l.full_name, l.id`, [learnerId, today]);

  return rows.map(row => {
    const { reminderDays, testId, attemptNo, startsAt, endsAt, vehicleId, outcome, needsReschedule, ...learner } = row;
    return {
      ...learner,
      stage: stage(row, today),
      flags: flags(row.daysToExpiry, reminderDays, outcome === 'passed'),
      test: testId && startsAt && endsAt ? {
        id: testId, attemptNo, startsAt: isoIst(startsAt), endsAt: isoIst(endsAt),
        vehicleId, outcome, needsReschedule,
      } : null,
    };
  });
}

export function listTracker(deps: Licensing) {
  return tracker(deps, null);
}

export async function getLicence(deps: Licensing, actor: AuthUser, learnerId: number) {
  if (actor.role === 'learner' && actor.learnerId !== learnerId) throw forbidden();
  const [row] = await tracker(deps, learnerId);
  if (!row) throw notFound();
  return row;
}

export async function addLicence({ db }: Licensing, actor: AuthUser, learnerId: number, input: Licence) {
  const now = clock.now();
  if (input.issuedOn > istDate(now)) {
    throw badRequest('ISSUE_DATE_IN_FUTURE', 'The issue date cannot be in the future.');
  }

  const { rows } = await db.pool.query(`
    INSERT INTO learner_licences (learner_id, vehicle_type, licence_number, issued_on, created_by, created_at)
    SELECT id, $2, $3, $4, $5, $6 FROM learners WHERE id = $1
    ON CONFLICT (learner_id, vehicle_type, issued_on) DO NOTHING
    RETURNING id, learner_id AS "learnerId", vehicle_type AS "vehicleType", licence_number AS "licenceNumber",
              issued_on AS "issuedOn", earliest_test_on AS "earliestTestOn", expires_on AS "expiresOn"`,
  [learnerId, input.vehicleType, input.licenceNumber ?? '', input.issuedOn, actor.id, now]);

  if (rows[0]) return rows[0];
  if (!(await db.pool.query('SELECT 1 FROM learners WHERE id = $1', [learnerId])).rowCount) throw notFound();
  throw conflict('LICENCE_ALREADY_RECORDED', 'A licence with this issue date is already recorded.');
}

type Enrolment = {
  id: number;
  learnerId: number;
  userId: number | null;
  vehicleType: Licence['vehicleType'];
  schoolCar: boolean;
  blockMinutes: number;
};

type Test = {
  id: number;
  enrolmentId: number;
  learnerId: number;
  licenceId: number;
  startsAt: Date;
  endsAt: Date;
  vehicleId: number | null;
  attemptNo: number;
  outcome: Outcome | 'scheduled';
  outcomeRecordedAt: Date | null;
  needsReschedule: boolean;
};

const testColumns = `id, enrolment_id AS "enrolmentId", learner_id AS "learnerId", licence_id AS "licenceId",
                     starts_at AS "startsAt", ends_at AS "endsAt", vehicle_id AS "vehicleId",
                     attempt_no AS "attemptNo", outcome, outcome_recorded_at AS "outcomeRecordedAt",
                     needs_reschedule AS "needsReschedule"`;

function presentTest(test: Test) {
  return {
    ...test,
    startsAt: isoIst(test.startsAt),
    endsAt: isoIst(test.endsAt),
    outcomeRecordedAt: test.outcomeRecordedAt && isoIst(test.outcomeRecordedAt),
  };
}

async function course(client: PoolClient, ref: { enrolmentId: number } | { testId: number }, lock: boolean) {
  const { rows: [enrolment] } = await client.query<Enrolment>(`
    SELECT e.id, e.learner_id AS "learnerId", l.user_id AS "userId", e.vehicle_type AS "vehicleType",
           c.includes_licence_help AS "schoolCar",
           COALESCE((SELECT value::integer FROM settings WHERE key = 'test_block_minutes'), 120) AS "blockMinutes"
    FROM enrolments e JOIN learners l ON l.id = e.learner_id JOIN courses c ON c.id = e.course_id
    WHERE NOT c.for_licence_holders
      AND e.id = COALESCE($1::integer, (SELECT enrolment_id FROM driving_tests WHERE id = $2))
    ${lock ? 'FOR UPDATE OF e' : ''}`,
  'testId' in ref ? [null, ref.testId] : [ref.enrolmentId, null]);
  if (!enrolment) throw notFound();
  return enrolment;
}

function testWindow(enrolment: Enrolment, startsAt: Date, excludeTestId?: number): Ranking {
  return {
    learnerId: enrolment.learnerId,
    vehicleType: enrolment.vehicleType,
    startsAt,
    endsAt: new Date(startsAt.getTime() + enrolment.blockMinutes * 60_000),
    excludeTestId,
  };
}

async function rankedCars(client: PoolClient, reservations: Reservations, window: Ranking) {
  return rankCars(await reservations.rankTestCars(client, window));
}

export function testCars(deps: Licensing, enrolmentId: number, startsAt: Date) {
  return deps.db.withTransaction(async client => {
    const enrolment = await course(client, { enrolmentId }, false);
    if (!enrolment.schoolCar) return [];
    const { rows: [open] } = await client.query<{ id: number }>(
      "SELECT id FROM driving_tests WHERE enrolment_id = $1 AND outcome = 'scheduled'", [enrolmentId],
    );
    return rankedCars(client, deps.reservations, testWindow(enrolment, startsAt, open?.id));
  });
}

async function lockCar(client: PoolClient, reservations: Reservations, window: Ranking, requested?: number) {
  const ranked = await rankedCars(client, reservations, window);
  const vehicleId = selectCar(ranked, requested);
  await client.query('SELECT id FROM vehicles WHERE id = $1 FOR UPDATE', [vehicleId]);
  // A concurrent booking may have committed while we waited for the lock.
  const fresh = await rankedCars(client, reservations, window);
  return selectCar(fresh, vehicleId);
}

function alreadyRecorded() {
  return conflict('OUTCOME_ALREADY_RECORDED', 'This test already has a result.');
}

type LicenceDates = { id: number; earliestTestOn: string; expiresOn: string };

export async function bookOrMove(deps: Licensing, actor: AuthUser, input: Booking | Move) {
  const { startsAt } = input;
  const testId = 'testId' in input ? input.testId : undefined;
  let window: Ranking | undefined;
  try {
    return await deps.db.withTransaction(async client => {
      const enrolment = await course(client, input, true);
      const { learnerId, vehicleType, userId } = enrolment;
      const { rows: attempts } = await client.query<{ id: number; outcome: Test['outcome'] }>(
        'SELECT id, outcome FROM driving_tests WHERE enrolment_id = $1 FOR UPDATE', [enrolment.id],
      );
      const open = attempts.find(test => test.outcome === 'scheduled');
      if (testId && open?.id !== testId) throw alreadyRecorded();
      if (attempts.some(test => test.outcome === 'passed')) throw alreadyRecorded();
      if (!testId && open) throw conflict('TEST_ALREADY_SCHEDULED', 'Move the existing test instead.');

      const { rows: [licence] } = await client.query<LicenceDates>(`
        SELECT id, earliest_test_on AS "earliestTestOn", expires_on AS "expiresOn"
        FROM learner_licences WHERE learner_id = $1 AND vehicle_type = $2
        ORDER BY issued_on DESC LIMIT 1`, [learnerId, vehicleType]);
      checkTestDate(licence, istDate(startsAt));

      window = testWindow(enrolment, startsAt, testId);
      const { endsAt } = window;
      // Prioritise a learner clash even when their lesson also holds the preferred car.
      if (!await lockLearnerIfFree(client, learnerId, window, { drivingTestId: testId })) {
        throw conflict('LEARNER_BUSY', 'The learner already has a booking at that time.');
      }
      const vehicleId = enrolment.schoolCar
        ? await lockCar(client, deps.reservations, window, input.vehicleId)
        : null;

      const { rows: [test] } = testId
        ? await client.query<Test>(`
            UPDATE driving_tests
            SET starts_at = $2, ends_at = $3, vehicle_id = $4, licence_id = $5, needs_reschedule = FALSE
            WHERE id = $1 RETURNING ${testColumns}`, [testId, startsAt, endsAt, vehicleId, licence.id])
        : await client.query<Test>(`
            INSERT INTO driving_tests (learner_id, enrolment_id, licence_id, starts_at, ends_at,
                                       vehicle_id, attempt_no, created_by, created_at)
            VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING ${testColumns}`,
          [learnerId, enrolment.id, licence.id, startsAt, endsAt, vehicleId, attempts.length + 1, actor.id, clock.now()]);

      await deps.reservations.replaceTestReservations(client, {
        testId: test.id, learnerId, vehicleId, startsAt, endsAt,
      });
      if (userId) await notify(client, {
        userId,
        kind: testId ? 'test_moved' : 'test_booked',
        title: testId ? 'Driving test moved' : 'Driving test booked',
        body: `Your driving test is on ${isoIst(startsAt).slice(0, 16).replace('T', ' ')} IST.`,
        link: '/learner/licence',
      });
      return { test: presentTest(test), balancePaise: await balancePaise(client, learnerId) };
    });
  } catch (error) {
    // The failed transaction must roll back before we can offer a fresh ranking.
    const retryWindow = window;
    if (retryWindow && error && typeof error === 'object' && 'code' in error && error.code === '23P01') {
      if ('constraint' in error && error.constraint === 'reservations_learner_no_overlap') {
        throw conflict('LEARNER_BUSY', 'The learner already has a booking at that time.');
      }
      const alternatives = await deps.db.withTransaction(client => rankedCars(client, deps.reservations, retryWindow));
      throw unavailable(alternatives);
    }
    throw error;
  }
}

async function lockScheduledTest(client: PoolClient, testId: number) {
  const enrolment = await course(client, { testId }, true);
  const { rows: [test] } = await client.query<Test>(
    `SELECT ${testColumns} FROM driving_tests WHERE id = $1 FOR UPDATE`, [testId],
  );
  if (!test) throw notFound();
  if (test.outcome !== 'scheduled') throw alreadyRecorded();
  return { enrolment, test };
}

export function cancelTest({ db }: Licensing, testId: number) {
  return db.withTransaction(async client => {
    const { enrolment, test } = await lockScheduledTest(client, testId);
    // A cancelled booking is no longer evidence of who drove the car. Preserve staff decisions.
    await client.query(`
      UPDATE fines SET driving_test_id = NULL,
        learner_id = CASE WHEN traced_by = 'staff' THEN learner_id END,
        instructor_id = CASE WHEN traced_by = 'staff' THEN instructor_id END,
        trace_basis = CASE WHEN traced_by = 'staff' THEN trace_basis END,
        traced_by = CASE WHEN traced_by = 'staff' THEN 'staff' ELSE 'none' END
      WHERE driving_test_id = $1`, [testId]);
    // Both resource holds cascade on delete. Called-off tests do not consume an attempt.
    await client.query('DELETE FROM driving_tests WHERE id = $1', [testId]);
    if (enrolment.userId) await notify(client, {
      userId: enrolment.userId, kind: 'test_cancelled', title: 'Driving test cancelled',
      body: `Your driving test on ${isoIst(test.startsAt).slice(0, 16).replace('T', ' ')} IST was cancelled.`,
      link: '/learner/licence',
    });
  });
}

export function recordOutcome({ db }: Licensing, testId: number, outcome: Outcome) {
  return db.withTransaction(async client => {
    const { enrolment, test: current } = await lockScheduledTest(client, testId);
    const now = clock.now();
    if (now < current.startsAt) throw conflict('TEST_NOT_STARTED', 'The test has not started yet.');
    const { rows: [test] } = await client.query<Test>(`
      UPDATE driving_tests SET outcome = $2, outcome_recorded_at = $3, needs_reschedule = FALSE
      WHERE id = $1 RETURNING ${testColumns}`, [testId, outcome, now]);
    // Preserve the elapsed allocation. An outcome at the exact start would create an empty range.
    await client.query('DELETE FROM reservations WHERE driving_test_id = $1 AND lower(during) >= $2',
      [testId, now]);
    await client.query(`
      UPDATE reservations SET during = tstzrange(lower(during), $2, '[)')
      WHERE driving_test_id = $1 AND upper(during) > $2`, [testId, now]);
    const { userId, learnerId } = enrolment;

    if (outcome === 'passed') {
      await client.query("UPDATE enrolments SET status = 'completed' WHERE id = $1", [enrolment.id]);
      const { rows: courses } = await client.query<{ name: string }>(`
        SELECT name FROM courses c
        WHERE NOT EXISTS (SELECT 1 FROM enrolments e WHERE e.learner_id = $1 AND e.course_id = c.id)
        ORDER BY c.id`, [learnerId]);
      const names = courses.map(course => course.name).join(', ');
      if (userId) await notify(client, {
        userId,
        kind: 'test_passed',
        title: 'You passed your driving test!',
        body: 'Please review your course.' + (names ? ` Other courses you can take include ${names}.` : ''),
        link: `/learner/review?enrolmentId=${enrolment.id}`,
      });
      return { test: presentTest(test), next: null };
    }

    const { rows: [licence] } = await client.query<LicenceDates & { extraPrice: number }>(`
      SELECT id, earliest_test_on AS "earliestTestOn", expires_on AS "expiresOn",
             COALESCE((SELECT value::integer FROM settings WHERE key = 'extra_lesson_price_paise'), 45000) AS "extraPrice"
      FROM learner_licences WHERE id = $1`, [test.licenceId]);
    const cost = (licence.extraPrice / 100).toLocaleString('en-IN', { style: 'currency', currency: 'INR' });
    if (userId) await notify(client, {
      userId,
      kind: 'test_failed',
      title: 'Driving test result',
      body: `You did not pass this time. You can book extra lessons for ${cost} each. A new date will follow.`,
      link: '/learner/licence',
    });
    return { test: presentTest(test), next: retestDates(licence, istDate(now)) };
  });
}

export async function addReview({ db }: Licensing, actor: AuthUser, input: Review) {
  const { rows: [course] } = await db.pool.query<{ learnerId: number; passed: boolean }>(`
    SELECT e.learner_id AS "learnerId", EXISTS (
      SELECT 1 FROM driving_tests t WHERE t.enrolment_id = e.id AND t.outcome = 'passed'
    ) AS passed
    FROM enrolments e WHERE e.id = $1`, [input.enrolmentId]);
  if (!course) throw notFound();
  if (course.learnerId !== actor.learnerId) throw forbidden();
  if (!course.passed) throw conflict('NOT_PASSED', 'You can review your course after passing the test.');

  const { rows: [review] } = await db.pool.query(`
    INSERT INTO reviews (learner_id, enrolment_id, rating, comment, created_at)
    VALUES ($1, $2, $3, $4, $5) ON CONFLICT (enrolment_id) DO NOTHING
    RETURNING id, learner_id AS "learnerId", enrolment_id AS "enrolmentId", rating, comment, created_at AS "createdAt"`,
  [course.learnerId, input.enrolmentId, input.rating, input.comment ?? '', clock.now()]);
  if (!review) throw conflict('ALREADY_REVIEWED', 'You have already reviewed this course.');
  return { ...review, createdAt: isoIst(review.createdAt) };
}
