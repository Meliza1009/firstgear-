import '../setup.js';
import { existsSync } from 'node:fs';
import { afterEach, expect, it } from 'vitest';
import { clock } from '../../src/clock.js';
import { instantFromIst } from '../../src/lib/time.js';
import { fixture, integration } from './fixtures.js';

const issueDate = '2026-08-31';
const atEight = (day: string) => day + 'T08:00:00+05:30';

async function setup(schoolCar: boolean) {
  const { api, pool, createUser } = await fixture();
  clock.setTestNow(instantFromIst(issueDate, 600));
  const office = await createUser('office');
  const { rows: [course] } = await pool.query(`
    INSERT INTO courses (code, name, vehicle_type, price_paise, lessons_included, lesson_minutes, includes_licence_help)
    VALUES ('exam', 'Driving course', 'car', 750000, 20, 45, $1) RETURNING id`, [schoolCar]);

  async function candidate() {
    const user = await createUser('learner');
    const { rows: [learner] } = await pool.query<{ id: number }>(`
      INSERT INTO learners (user_id, full_name, phone, created_at)
      VALUES ($1, 'Test learner', '0000000001', $2)
      ON CONFLICT (user_id) DO UPDATE SET full_name = excluded.full_name RETURNING id`, [user.id, clock.now()]);
    const { rows: [enrolment] } = await pool.query<{ id: number }>(`
      INSERT INTO enrolments (learner_id, course_id, vehicle_type, lessons_purchased, form_text, enrolled_at)
      VALUES ($1, $2, 'car', 20, 'Course agreement', $3) RETURNING id`, [learner.id, course.id, clock.now()]);
    const url = '/api/learners/' + learner.id + '/licence';
    const issue = (issuedOn = issueDate) => api().post(url + 's').set('Authorization', office.auth)
      .send({ vehicleType: 'car', issuedOn });
    const book = (day: string) => api().post('/api/driving-tests').set('Authorization', office.auth)
      .send({ enrolmentId: enrolment.id, startsAt: atEight(day) });
    const status = (auth = user.auth) => api().get(url).set('Authorization', auth);
    return { user, learnerId: learner.id, enrolmentId: enrolment.id, issue, book, status };
  }

  const move = (id: number, day: string, vehicleId?: number) =>
    api().post('/api/driving-tests/' + id + '/move').set('Authorization', office.auth)
      .send({ startsAt: atEight(day), vehicleId });
  return { api, pool, createUser, office, candidate, move };
}

integration('Licences and driving tests', () => {
  afterEach(() => clock.setTestNow(null));

  it('A12 uses generated dates, permits both boundaries and preserves the original test on a failed move', async () => {
    const { api, office, createUser, candidate, move } = await setup(false);
    const learner = await candidate();
    const other = await createUser('learner');
    await learner.status(other.auth).expect(403);
    expect((await learner.status().expect(200)).body.stage).toBe('Documents pending');
    expect((await learner.book('2026-09-30').expect(409)).body.code).toBe('NO_LICENCE');
    expect((await learner.issue('2026-09-01').expect(400)).body.code).toBe('ISSUE_DATE_IN_FUTURE');
    expect((await learner.issue().expect(201)).body).toMatchObject({
      earliestTestOn: '2026-09-30', expiresOn: '2027-02-28',
    });
    expect((await learner.status().expect(200)).body.stage).toBe('Waiting (30 days)');
    expect((await learner.book('2026-09-29').expect(409)).body).toMatchObject({
      code: 'TEST_TOO_EARLY', details: { earliestTestOn: '2026-09-30' },
    });
    clock.setTestNow(instantFromIst('2026-09-30', 420));
    expect((await learner.status().expect(200)).body.stage).toBe('Eligible for test');
    const { body: { test, balancePaise } } = await learner.book('2026-09-30').expect(201);
    expect(balancePaise).toBe(0);
    expect(test).toMatchObject({ outcome: 'scheduled', attemptNo: 1, vehicleId: null });
    expect((await learner.book('2026-10-01').expect(409)).body.code).toBe('TEST_ALREADY_SCHEDULED');
    await move(test.id, '2027-02-28').expect(200);
    expect((await move(test.id, '2027-03-01').expect(409)).body).toMatchObject({
      code: 'LICENCE_EXPIRED', details: { expiresOn: '2027-02-28' },
    });
    const { body: tracker } = await api().get('/api/licence-tracker').set('Authorization', office.auth).expect(200);
    expect(tracker).toMatchObject([{
      stage: 'Test booked', test: { id: test.id, startsAt: atEight('2027-02-28'), attemptNo: 1 },
    }]);
  });

  it('A13 races two bookings for Car 4 and preserves the winning reservation when a move conflicts with a lesson', async () => {
    const { api, pool, office, createUser, candidate, move } = await setup(true);
    const instructorUser = await createUser('instructor');
    const { rows: [instructor] } = await pool.query(`
      INSERT INTO instructors (user_id, hourly_rate_paise) VALUES ($1, 30000)
      ON CONFLICT (user_id) DO UPDATE SET hourly_rate_paise = 30000 RETURNING id`, [instructorUser.id]);
    const { rows: [spare, favourite] } = await pool.query(`
      INSERT INTO vehicles (label, plate, vehicle_type)
      VALUES ('Car 3', 'DEMO-3', 'car'), ('Car 4', 'DEMO-4', 'car') RETURNING id`);
    const learners = [await candidate(), await candidate()];
    let minute = 420;
    for (const learner of learners) {
      await learner.issue().expect(201);
      for (const [vehicle, minutes] of [[spare.id, 45], [favourite.id, 30], [favourite.id, 35]]) {
        await pool.query(`
          INSERT INTO lessons (learner_id, enrolment_id, kind, instructor_id, vehicle_id, starts_at, ends_at,
                               status, actual_minutes, pay_rate_paise, completed_at, created_at)
          VALUES ($1, $2, 'course', $3, $4, $5, $6, 'completed', $7, 30000, $6, $5)`,
        [learner.learnerId, learner.enrolmentId, instructor.id, vehicle,
          instantFromIst('2026-09-01', minute), instantFromIst('2026-09-01', minute + minutes), minutes]);
        minute += 60;
      }
    }
    clock.setTestNow(instantFromIst('2026-09-30', 420));
    const cars = await api().get('/api/enrolments/' + learners[0].enrolmentId + '/test-cars')
      .query({ startsAt: atEight('2026-09-30') }).set('Authorization', office.auth).expect(200);
    expect(cars.body).toEqual([
      { vehicleId: favourite.id, label: 'Car 4', practiceMinutes: 65, free: true },
      { vehicleId: spare.id, label: 'Car 3', practiceMinutes: 45, free: true },
    ]);
    const attempts = await Promise.all(learners.map(learner => learner.book('2026-09-30')));
    expect(attempts.map(result => result.status).sort()).toEqual([201, 409]);
    const winner = attempts.find(result => result.status === 201)!.body.test;
    expect(winner.vehicleId).toBe(favourite.id);
    const busy = {
      code: 'VEHICLE_UNAVAILABLE',
      details: { alternatives: [
        { vehicleId: favourite.id, free: false, practiceMinutes: 65 },
        { vehicleId: spare.id, free: true, practiceMinutes: 45 },
      ] },
    };
    expect(attempts.find(result => result.status === 409)!.body).toMatchObject(busy);

    const third = await candidate();
    await pool.query(`
      WITH hold AS (
        INSERT INTO lessons (learner_id, enrolment_id, kind, instructor_id, vehicle_id, starts_at, ends_at, created_at)
        VALUES ($1, $2, 'course', $3, $4, $5, $6, $7) RETURNING *
      )
      INSERT INTO reservations (lesson_id, vehicle_id, during)
      SELECT id, vehicle_id, tstzrange(starts_at, ends_at, '[)') FROM hold`,
    [third.learnerId, third.enrolmentId, instructor.id, favourite.id,
      instantFromIst('2026-10-01', 510), instantFromIst('2026-10-01', 555), clock.now()]);
    expect((await move(winner.id, '2026-10-01').expect(409)).body).toMatchObject(busy);
    const reserved = () => pool.query(`
      SELECT vehicle_id, lower(during) AS start FROM reservations
      WHERE driving_test_id = $1 AND vehicle_id IS NOT NULL`, [winner.id]);
    expect((await reserved()).rows).toEqual([{ vehicle_id: favourite.id, start: instantFromIst('2026-09-30', 480) }]);
    await move(winner.id, '2026-10-01', spare.id).expect(200);
    expect((await reserved()).rows).toEqual([{ vehicle_id: spare.id, start: instantFromIst('2026-10-01', 480) }]);
  });

  it('A13 shows the remaining balance and releases both holds on cancellation without using an attempt', async () => {
    const { api, pool, office, candidate, move } = await setup(true);
    const learner = await candidate();
    await learner.issue().expect(201);
    const { rows: [car] } = await pool.query(`
      INSERT INTO vehicles (label, plate, vehicle_type) VALUES ('Car 4', 'DEMO-4', 'car') RETURNING id`);
    const { rows: [bill] } = await pool.query(`
      INSERT INTO invoices (learner_id, enrolment_id, issued_on, created_at)
      VALUES ($1, $2, $3, $4) RETURNING id`, [learner.learnerId, learner.enrolmentId, issueDate, clock.now()]);
    await pool.query(`
      INSERT INTO invoice_lines (invoice_id, category, description, amount_paise)
      VALUES ($1, 'course_fee', 'School fee', 635593), ($1, 'gst', 'GST', 114407)`, [bill.id]);
    await pool.query(`
      INSERT INTO payments (invoice_id, amount_paise, method, client_ref, received_at)
      VALUES ($1, 225000, 'upi', 'first-payment', $2), ($1, 150000, 'card', 'second-payment', $2)`,
    [bill.id, clock.now()]);

    const { body: { test, balancePaise } } = await learner.book('2026-09-30').expect(201);
    expect(balancePaise).toBe(375000);
    expect(test).toMatchObject({ vehicleId: car.id, attemptNo: 1 });
    expect((await move(test.id, '2026-10-01').expect(200)).body).toMatchObject({
      test: { id: test.id, vehicleId: car.id, startsAt: atEight('2026-10-01') }, balancePaise,
    });
    const cancel = (auth: string) => api().delete('/api/driving-tests/' + test.id).set('Authorization', auth);
    await cancel(learner.user.auth).expect(403);
    const holds = () => pool.query('SELECT id FROM reservations WHERE driving_test_id = $1', [test.id]);
    expect((await holds()).rowCount).toBe(2);
    await pool.query(`
      INSERT INTO fines (vehicle_id, offence_at, description, amount_paise, driving_test_id,
                         learner_id, traced_by, trace_basis, created_at)
      VALUES ($1, $2, 'First fine', 5000, $3, $4, 'system', 'test', $5),
             ($1, $2, 'Second fine', 5000, $3, $4, 'staff', 'manual', $5)`,
    [car.id, atEight('2026-10-01'), test.id, learner.learnerId, clock.now()]);
    await cancel(office.auth).expect(204);
    expect((await holds()).rowCount).toBe(0);
    expect((await learner.status().expect(200)).body.test).toBeNull();
    const notices = await pool.query("SELECT link FROM notifications WHERE user_id = $1 AND kind = 'test_cancelled'",
      [learner.user.id]);
    expect(notices.rows).toEqual([{ link: '/learner/licence' }]);
    const fines = await pool.query(`
      SELECT driving_test_id, learner_id, traced_by, trace_basis FROM fines WHERE vehicle_id = $1 ORDER BY id`, [car.id]);
    expect(fines.rows).toEqual([
      { driving_test_id: null, learner_id: null, traced_by: 'none', trace_basis: null },
      { driving_test_id: null, learner_id: learner.learnerId, traced_by: 'staff', trace_basis: 'manual' },
    ]);
    const { body: { test: rebooked } } = await learner.book('2026-10-01').expect(201);
    expect(rebooked).toMatchObject({ vehicleId: car.id, attemptNo: 1 });
    expect(rebooked.id).not.toBe(test.id);
  });

  it('A25 refuses a test overlapping the learner’s lesson even when a school car is not needed', async () => {
    const { api, pool, office, createUser, candidate } = await setup(false);
    const learner = await candidate();
    await learner.issue().expect(201);
    const teacher = await createUser('instructor');
    await pool.query(`
      WITH car AS (
        INSERT INTO vehicles (label, plate, vehicle_type) VALUES ('Car 4', 'DEMO-4', 'car') RETURNING id
      ), lesson AS (
        INSERT INTO lessons (learner_id, enrolment_id, kind, instructor_id, vehicle_id, starts_at, ends_at, created_at)
        SELECT $1, $2, 'course', i.id, car.id, $3, $4, $5 FROM instructors i CROSS JOIN car WHERE i.user_id = $6
        RETURNING *
      )
      INSERT INTO reservations (lesson_id, learner_id, during)
      SELECT id, learner_id, tstzrange(starts_at, ends_at, '[)') FROM lesson`,
    [learner.learnerId, learner.enrolmentId, instantFromIst('2026-09-30', 420),
      instantFromIst('2026-09-30', 465), clock.now(), teacher.id]);
    const conflict = await api().post('/api/driving-tests').set('Authorization', office.auth)
      .send({ enrolmentId: learner.enrolmentId, startsAt: '2026-09-30T07:00:00+05:30' }).expect(409);
    expect(conflict.body.code).toBe('LEARNER_BUSY');
    expect((await learner.book('2026-09-30').expect(201)).body.test.attemptNo).toBe(1);
  });

  it('A14 releases only unused reservation time and keeps the recorded test', async () => {
    const { api, pool, office, candidate } = await setup(true);
    const learner = await candidate();
    await learner.issue().expect(201);
    await pool.query("INSERT INTO vehicles (label, plate, vehicle_type) VALUES ('Car 4', 'DEMO-4', 'car')");
    const { body: { test } } = await learner.book('2026-09-30').expect(201);
    const url = '/api/driving-tests/' + test.id;
    clock.setTestNow(instantFromIst('2026-09-30', 510));
    await api().post(url + '/outcome').set('Authorization', office.auth).send({ outcome: 'failed' }).expect(200);
    const reservations = await pool.query(`
      SELECT lower(during) AS start, upper(during) AS finish FROM reservations WHERE driving_test_id = $1`, [test.id]);
    const used = { start: instantFromIst('2026-09-30', 480), finish: clock.now() };
    expect(reservations.rows).toEqual([used, used]);
    const cancel = await api().delete(url).set('Authorization', office.auth).expect(409);
    expect(cancel.body.code).toBe('OUTCOME_ALREADY_RECORDED');
    const { body: { test: next } } = await learner.book('2026-10-01').expect(201);
    clock.setTestNow(instantFromIst('2026-10-01', 480));
    await api().post('/api/driving-tests/' + next.id + '/outcome')
      .set('Authorization', office.auth).send({ outcome: 'passed' }).expect(200);
    expect((await pool.query('SELECT id FROM reservations WHERE driving_test_id = $1', [next.id])).rowCount).toBe(0);
  });

  it('A14 retains the first failure, notifies for each result and allows one review after passing', async () => {
    const { api, pool, office, candidate, createUser } = await setup(false);
    const learner = await candidate();
    await learner.issue().expect(201);
    const outcome = (id: number, value: string) => api().post('/api/driving-tests/' + id + '/outcome')
      .set('Authorization', office.auth).send({ outcome: value });
    const review = (auth = learner.user.auth) => api().post('/api/reviews').set('Authorization', auth)
      .send({ enrolmentId: learner.enrolmentId, rating: 5 });
    const { body: { test: first } } = await learner.book('2026-09-30').expect(201);
    expect((await outcome(first.id, 'passed').expect(409)).body.code).toBe('TEST_NOT_STARTED');
    clock.setTestNow(instantFromIst('2026-09-30', 540));
    const { body: failed } = await outcome(first.id, 'failed').expect(200);
    expect(failed.next).toEqual({ earliestRetestOn: '2026-10-01', licenceExpiresOn: '2027-02-28' });
    expect((await learner.status().expect(200)).body.stage).toBe('Failed, needs new test date');
    expect((await review().expect(409)).body.code).toBe('NOT_PASSED');
    const { body: { test: second } } = await learner.book('2026-10-01').expect(201);
    clock.setTestNow(instantFromIst('2026-10-01', 540));
    await outcome(second.id, 'passed').expect(200);
    expect((await outcome(second.id, 'failed').expect(409)).body.code).toBe('OUTCOME_ALREADY_RECORDED');
    expect((await learner.status().expect(200)).body.stage).toBe('Passed');
    const tests = await pool.query(`
      SELECT attempt_no, outcome FROM driving_tests WHERE enrolment_id = $1 ORDER BY attempt_no`, [learner.enrolmentId]);
    expect(tests.rows).toEqual([{ attempt_no: 1, outcome: 'failed' }, { attempt_no: 2, outcome: 'passed' }]);
    const notices = await pool.query(`
      SELECT kind FROM notifications WHERE user_id = $1 AND kind IN ('test_failed', 'test_passed') ORDER BY id`,
    [learner.user.id]);
    expect(notices.rows).toEqual([{ kind: 'test_failed' }, { kind: 'test_passed' }]);
    await review((await createUser('learner')).auth).expect(403);
    await review().expect(201);
    expect((await review().expect(409)).body.code).toBe('ALREADY_REVIEWED');
  });

  const reports = existsSync(new URL('../../src/modules/reports/routes.ts', import.meta.url));
  it.skipIf(!reports)('A14 counts only the failed first attempt in the weekly owner report', async () => {
    const { api, office, candidate, createUser } = await setup(false);
    const learner = await candidate();
    await learner.issue().expect(201);
    for (const [date, outcome] of [['2026-09-30', 'failed'], ['2026-10-01', 'passed']]) {
      const { body: { test } } = await learner.book(date).expect(201);
      clock.setTestNow(instantFromIst(date, 540));
      await api().post('/api/driving-tests/' + test.id + '/outcome')
        .set('Authorization', office.auth).send({ outcome }).expect(200);
    }
    const owner = await createUser('owner');
    const report = await api().get('/api/reports/owner?period=week').set('Authorization', owner.auth).expect(200);
    expect(report.body.firstTryPassRate).toEqual({ passed: 0, attempts: 1, rate: 0 });
  });
});
