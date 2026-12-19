import type { Pool } from 'pg';
import { afterEach, expect, it } from 'vitest';
import { clock } from '../../src/clock.js';
import { instantFromIst } from '../../src/lib/time.js';
import { fixture, integration } from './fixtures.js';

const day = '2026-12-21';

async function enrol(pool: Pool, userId: number) {
  const { rows: [learner] } = await pool.query(`
    INSERT INTO learners (user_id, full_name, phone, created_at) VALUES ($1, 'Practice Learner', '0000000001', $2)
    ON CONFLICT (user_id) DO UPDATE SET full_name = excluded.full_name RETURNING id`, [userId, clock.now()]);
  const { rows: [course] } = await pool.query(`
    INSERT INTO courses (code, name, vehicle_type, price_paise, lessons_included, lesson_minutes,
                         simulator_sessions, includes_theory_classes)
    VALUES ($1, 'Car Learner', 'car', 750000, 20, 45, 4, true) RETURNING id`, ['training-' + userId]);
  const { rows: [enrolment] } = await pool.query(`
    INSERT INTO enrolments (learner_id, course_id, vehicle_type, lessons_purchased, ll_test_on, form_text, enrolled_at)
    VALUES ($1, $2, 'car', 20, $3, 'Practice form', $4) RETURNING id`, [learner.id, course.id, day, clock.now()]);
  return { learnerId: learner.id as number, enrolmentId: enrolment.id as number };
}

integration('Training', () => {
  afterEach(() => clock.setTestNow(null));

  it('A10 completes a started lesson once and limits access to ratings and notes', async () => {
    const { api, pool, createUser } = await fixture();
    const learner = await createUser('learner');
    const { learnerId, enrolmentId } = await enrol(pool, learner.id);
    const teacher = await createUser('instructor');
    const substitute = await createUser('instructor');
    const parent = await createUser('parent');
    const unrelated = await createUser('parent');
    await pool.query('INSERT INTO learner_parents (learner_id, parent_user_id) VALUES ($1, $2)', [learnerId, parent.id]);
    const { rows: [instructor] } = await pool.query(`
      INSERT INTO instructors (user_id, hourly_rate_paise) VALUES ($1, 30000)
      ON CONFLICT (user_id) DO UPDATE SET hourly_rate_paise = 30000 RETURNING id`, [teacher.id]);
    const { rows: [car] } = await pool.query(`
      INSERT INTO vehicles (label, plate, vehicle_type) VALUES ($1, $2, 'car') RETURNING id`,
    ['Training ' + learnerId, 'TEST-' + learnerId]);
    const { rows: [steering, parking, scooter] } = await pool.query(`
      INSERT INTO skills (vehicle_type, name) VALUES ('car', $1), ('car', $2), ('scooter', $3) RETURNING id`,
    ['Steering ' + learnerId, 'Parking ' + learnerId, 'Balance ' + learnerId]);
    const starts = instantFromIst(day, 420);
    const { rows: [lesson] } = await pool.query(`
      INSERT INTO lessons (learner_id, enrolment_id, kind, instructor_id, vehicle_id, starts_at, ends_at, created_at)
      VALUES ($1, $2, 'course', $3, $4, $5, $6, $7) RETURNING id`,
    [learnerId, enrolmentId, instructor.id, car.id, starts, instantFromIst(day, 465), clock.now()]);
    const data = { actualMinutes: 42, note: 'Practise turns.', ratings: [{ skillId: steering.id, rating: 3 }] };
    const complete = (auth: string, body = data) =>
      api().post('/api/lessons/' + lesson.id + '/complete').set('Authorization', auth).send(body);
    clock.setTestNow(instantFromIst(day, 419));
    expect((await complete(teacher.auth).expect(409)).body.code).toBe('LESSON_NOT_STARTED');
    clock.setTestNow(starts);
    await complete(substitute.auth).expect(403);
    await complete(teacher.auth, { ...data, ratings: [...data.ratings, { skillId: scooter.id, rating: 1 }] }).expect(400);
    const done = await complete(teacher.auth).expect(200);
    expect(done.body).toMatchObject({ status: 'completed', actualMinutes: 42, learnerId, enrolmentId });
    expect(done.body).not.toHaveProperty('payRatePaise');
    expect((await complete(teacher.auth).expect(409)).body.code).toBe('LESSON_NOT_BOOKED');
    await pool.query('UPDATE instructors SET hourly_rate_paise = 35000 WHERE id = $1', [instructor.id]);
    const saved = await pool.query('SELECT actual_minutes, pay_rate_paise, completed_at FROM lessons WHERE id = $1', [lesson.id]);
    expect(saved.rows[0]).toEqual({ actual_minutes: 42, pay_rate_paise: 30000, completed_at: starts });

    const progress = (auth: string) => api().get('/api/learners/' + learnerId + '/progress').set('Authorization', auth);
    const { body } = await progress(substitute.auth).expect(200);
    expect(body.lessons).toEqual({ entitled: 20, counted: 1, left: 19 });
    expect(body.skills).toEqual(expect.arrayContaining([
      expect.objectContaining({ skillId: steering.id, latestRating: 3, timesPractised: 1, ratedOn: day }),
      expect.objectContaining({ skillId: parking.id, latestRating: null, timesPractised: 0 }),
    ]));
    expect(body.notes).toEqual([expect.objectContaining({ date: day, note: data.note })]);
    expect((await progress(parent.auth).expect(200)).body).toEqual(body);
    await progress(unrelated.auth).expect(403);
    const linked = await api().get('/api/parent/learners').set('Authorization', parent.auth).expect(200);
    expect(linked.body).toEqual([expect.objectContaining({ id: learnerId })]);
  });

  it('serializes the final two competing simulator recordings and enforces course contents', async () => {
    const { api, pool, createUser } = await fixture();
    const { enrolmentId } = await enrol(pool, (await createUser('learner')).id);
    const office = await createUser('office');
    const record = (kind = 'simulator') =>
      api().post('/api/enrolments/' + enrolmentId + '/sessions').set('Authorization', office.auth)
        .send({ kind, attendedOn: day });
    await record('theory').expect(201);
    expect((await record('road_signs').expect(409)).body.code).toBe('NOT_IN_COURSE');
    for (let i = 0; i < 3; i++) await record().expect(201);
    const final = await Promise.all([record(), record()]);
    expect(final.map(res => res.status).sort()).toEqual([201, 409]);
    expect(final.find(res => res.status === 409)?.body.code).toBe('NO_SESSIONS_LEFT');
  });

  it('A11 grades a full quiz on the server and shows readiness from each learner’s latest attempt', async () => {
    const { api, pool, createUser } = await fixture();
    const office = await createUser('office');
    const learner = await createUser('learner');
    const { learnerId } = await enrol(pool, learner.id);
    const below = await enrol(pool, (await createUser('learner')).id);
    const none = await enrol(pool, (await createUser('learner')).id);
    await pool.query(`
      INSERT INTO settings (key, value, description)
      VALUES ('quiz_question_count', '10', 'Sample size'), ('quiz_ready_percent', '80', 'Sample threshold')
      ON CONFLICT (key) DO UPDATE SET value = excluded.value`);
    await pool.query(`
      INSERT INTO quiz_questions (topic, question, options, correct_option)
      SELECT 'traffic_rules', 'Sample ' || n, '["First","Second"]'::jsonb, n % 2 FROM generate_series(1,10) n`);
    const questions = await api().get('/api/quiz/questions').set('Authorization', learner.auth).expect(200);
    expect(questions.body).toHaveLength(10);
    for (const q of questions.body) expect(Object.keys(q).sort()).toEqual(['id', 'options', 'question', 'topic']);
    const ids = questions.body.map((q: { id: number }) => q.id);
    const { rows: keys } = await pool.query(
      'SELECT id, correct_option FROM quiz_questions WHERE id = ANY($1::int[]) ORDER BY id', [ids]);
    const answers = keys.map(({ id, correct_option }, index) => ({
      questionId: id, option: index < 8 ? correct_option : (correct_option + 1) % 2,
    }));
    const submit = () => api().post('/api/quiz-attempts').set('Authorization', learner.auth);
    await submit().send({ answers: answers.slice(1) }).expect(400);
    await submit().send({ answers, score: 10 }).expect(400);
    const result = await submit().send({ answers }).expect(201);
    expect(result.body).toMatchObject({ score: 8, total: 10 });
    expect(result.body.results[0]).toEqual({
      questionId: keys[0].id, chosen: answers[0].option, correctOption: keys[0].correct_option,
    });
    const history = await api().get('/api/quiz-attempts').set('Authorization', learner.auth).expect(200);
    expect(history.body).toEqual([expect.objectContaining({ learnerId, score: 8, total: 10 })]);
    await api().get('/api/quiz-attempts').query({ learnerId: below.learnerId }).set('Authorization', learner.auth).expect(403);
    await pool.query(`
      INSERT INTO quiz_attempts (learner_id, score, total, answers, submitted_at)
      VALUES ($1, 10, 10, '[]', $2), ($1, 7, 10, '[]', $3)`,
    [below.learnerId, instantFromIst(day, 420), instantFromIst(day, 480)]);
    const list = await api().get('/api/readiness').query({ from: day, to: day })
      .set('Authorization', office.auth).expect(200);
    const row = (id: number) => list.body.find((item: { learner: { id: number } }) => item.learner.id === id);
    expect(row(learnerId)).toMatchObject({ attempts: 1, latestPercent: 80, status: 'ready' });
    expect(row(below.learnerId)).toMatchObject({ attempts: 2, latestPercent: 70, status: 'not_ready' });
    expect(row(none.learnerId)).toMatchObject({ attempts: 0, latestPercent: null, status: 'not_assessed' });
  });
});
