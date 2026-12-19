import type { PoolClient } from 'pg';
import type { AuthUser, Core } from '../../app.js';
import { clock } from '../../clock.js';
import { badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { notify } from '../../lib/notify.js';
import { isoIst } from '../../lib/time.js';
import type { Attempt, Completion, ReadinessRange, Session } from './schemas.js';

export type TrainingDeps = Pick<Core, 'db' | 'auth' | 'records'>;

// Both attendance decisions take the same lock and check the current assignment after waiting.
async function lockStartedLesson(client: PoolClient, actor: AuthUser, lessonId: number) {
  const { rows: [lesson] } = await client.query(`
    SELECT l.id, l.kind, l.status, l.learner_id AS "learnerId", a.full_name AS "learnerName", a.user_id AS "learnerUserId",
           l.enrolment_id AS "enrolmentId", i.id AS "instructorId", u.full_name AS "instructorName",
           v.id AS "vehicleId", v.label AS "vehicleLabel", v.vehicle_type AS "vehicleType",
           l.starts_at AS "startsAt", l.ends_at AS "endsAt", l.pickup,
           l.pickup_address AS "pickupAddress", l.needs_reschedule AS "needsReschedule"
    FROM lessons l JOIN learners a ON a.id = l.learner_id
    JOIN instructors i ON i.id = l.instructor_id JOIN users u ON u.id = i.user_id
    JOIN vehicles v ON v.id = l.vehicle_id
    WHERE l.id = $1 FOR UPDATE OF l`, [lessonId]);
  if (!lesson) throw notFound();
  const assigned = actor.role === 'instructor' && actor.instructorId === lesson.instructorId;
  if (!assigned && actor.role !== 'owner' && actor.role !== 'office') throw forbidden();
  if (lesson.status !== 'booked') throw conflict('LESSON_NOT_BOOKED', 'This lesson is no longer booked.');
  const now = clock.now();
  if (now < lesson.startsAt) throw conflict('LESSON_NOT_STARTED', 'This lesson has not started yet.');
  if (lesson.needsReschedule) throw conflict('LESSON_NEEDS_RESCHEDULE', 'Reschedule this lesson before recording attendance.');
  const { learnerUserId, vehicleType, startsAt, endsAt, ...details } = lesson;
  return {
    learnerUserId, vehicleType, now,
    lesson: { ...details, startsAt: isoIst(startsAt), endsAt: isoIst(endsAt) },
  };
}

export async function markNoShow(deps: TrainingDeps, actor: AuthUser, lessonId: number) {
  return deps.db.withTransaction(async client => {
    const { learnerUserId, lesson } = await lockStartedLesson(client, actor, lessonId);
    await client.query(`
      UPDATE lessons SET status = 'no_show', actual_minutes = 0, pay_rate_paise = 0
      WHERE id = $1`, [lessonId]);
    if (learnerUserId) {
      const start = lesson.startsAt.slice(0, 16).replace('T', ' ');
      const counted = lesson.enrolmentId ? ' It counts towards your course.' : '';
      await notify(client, {
        userId: learnerUserId, kind: 'lesson_no_show', title: 'Missed lesson',
        body: `You were marked absent for your lesson on ${start} IST.${counted}`,
        link: '/learner/lessons',
      });
    }
    return { ...lesson, status: 'no_show', actualMinutes: 0 };
  });
}

export async function completeLesson(deps: TrainingDeps, actor: AuthUser, lessonId: number, input: Completion) {
  return deps.db.withTransaction(async client => {
    const { vehicleType, now, lesson } = await lockStartedLesson(client, actor, lessonId);
    const { actualMinutes, note, ratings } = input;
    if (ratings.length) {
      const inserted = await client.query(`
        INSERT INTO lesson_skill_ratings (lesson_id, skill_id, rating)
        SELECT $1, s.id, r.rating
        FROM unnest($2::integer[], $3::smallint[]) AS r(skill_id, rating)
        JOIN skills s ON s.id = r.skill_id AND s.vehicle_type = $4`,
      [lessonId, ratings.map(r => r.skillId), ratings.map(r => r.rating), vehicleType]);
      if (inserted.rowCount !== ratings.length) {
        throw badRequest('INVALID_SKILL', 'Choose only skills for this vehicle type.');
      }
    }
    await client.query(`
      UPDATE lessons l SET status = 'completed', actual_minutes = $2, instructor_note = $3,
             completed_at = $4, pay_rate_paise = i.hourly_rate_paise
      FROM instructors i WHERE l.id = $1 AND l.instructor_id = i.id`, [lessonId, actualMinutes, note, now]);
    return {
      ...lesson, status: 'completed',
      actualMinutes, note, completedAt: isoIst(now),
    };
  });
}

export async function recordSession(deps: TrainingDeps, actor: AuthUser, enrolmentId: number, input: Session) {
  return deps.db.withTransaction(async client => {
    const { rows: [course] } = await client.query(`
      SELECT c.simulator_sessions, c.includes_theory_classes, c.includes_road_signs_class
      FROM enrolments e JOIN courses c ON c.id = e.course_id WHERE e.id = $1 FOR UPDATE OF e`, [enrolmentId]);
    if (!course) throw notFound();
    const included = {
      simulator: course.simulator_sessions > 0,
      theory: course.includes_theory_classes,
      road_signs: course.includes_road_signs_class,
    };
    if (!included[input.kind]) throw conflict('NOT_IN_COURSE', 'This session is not included in the course.');
    if (input.kind === 'simulator') {
      // Count after acquiring the enrolment lock so concurrent recordings cannot exceed the allowance.
      const { rows: [count] } = await client.query(`
        SELECT count(*)::int AS used FROM course_sessions WHERE enrolment_id = $1 AND kind = 'simulator'`,
      [enrolmentId]);
      if (count.used >= course.simulator_sessions) {
        throw conflict('NO_SESSIONS_LEFT', 'All simulator sessions have already been recorded.');
      }
    }
    const { rows: [session] } = await client.query(`
      INSERT INTO course_sessions (enrolment_id, kind, attended_on, recorded_by, created_at)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id, enrolment_id AS "enrolmentId", kind, attended_on AS "attendedOn"`,
    [enrolmentId, input.kind, input.attendedOn, actor.id, clock.now()]);
    return session;
  });
}

export async function linkedLearners(deps: TrainingDeps, actor: AuthUser) {
  const { rows } = await deps.db.pool.query(`
    SELECT a.id, a.full_name AS "fullName", a.learner_code AS "learnerCode", p.pays_for_course AS "paysForCourse"
    FROM learners a JOIN learner_parents p ON p.learner_id = a.id
    WHERE p.parent_user_id = $1 ORDER BY a.full_name, a.id`, [actor.id]);
  return rows;
}

export async function progress(deps: TrainingDeps, actor: AuthUser, learnerId: number) {
  const { pool } = deps.db;
  if (actor.role === 'learner' && actor.learnerId !== learnerId) throw forbidden();
  if (actor.role === 'parent') {
    const linked = await pool.query(
      'SELECT 1 FROM learner_parents WHERE learner_id = $1 AND parent_user_id = $2', [learnerId, actor.id]);
    if (!linked.rowCount) throw forbidden();
  }

  const { rows: enrolments } = await pool.query<{ id: number | null }>(`
    SELECT e.id FROM learners a LEFT JOIN enrolments e ON e.learner_id = a.id WHERE a.id = $1`, [learnerId]);
  if (!enrolments.length) throw notFound();
  const lessons = { entitled: 0, counted: 0, left: 0 };
  for (const { id } of enrolments) {
    if (id === null) continue;
    const counts = await deps.records.lessonCounts(pool, id);
    lessons.entitled += counts.entitled;
    lessons.counted += counts.counted;
    lessons.left += counts.left;
  }

  const { rows: skills } = await pool.query(`
    WITH practice AS (
      SELECT r.skill_id, r.rating, l.starts_at,
             count(*) OVER (PARTITION BY r.skill_id) AS times,
             row_number() OVER (PARTITION BY r.skill_id ORDER BY l.starts_at DESC, l.id DESC) AS position
      FROM lesson_skill_ratings r JOIN lessons l ON l.id = r.lesson_id
      WHERE l.learner_id = $1 AND l.status = 'completed'
    )
    SELECT s.id AS "skillId", s.name, p.rating AS "latestRating",
           (p.starts_at AT TIME ZONE 'Asia/Kolkata')::date AS "ratedOn",
           coalesce(p.times, 0)::int AS "timesPractised"
    FROM skills s LEFT JOIN practice p ON p.skill_id = s.id AND p.position = 1
    WHERE p.skill_id IS NOT NULL OR s.vehicle_type IN (
      SELECT vehicle_type FROM enrolments WHERE learner_id = $1
    )
    ORDER BY s.vehicle_type, s.sort_order, s.id`, [learnerId]);
  const { rows: notes } = await pool.query(`
    SELECT (l.starts_at AT TIME ZONE 'Asia/Kolkata')::date AS date, u.full_name AS "instructorName",
           l.instructor_note AS note
    FROM lessons l JOIN instructors i ON i.id = l.instructor_id JOIN users u ON u.id = i.user_id
    WHERE l.learner_id = $1 AND l.status = 'completed' AND l.instructor_note <> ''
    ORDER BY l.starts_at DESC, l.id DESC`, [learnerId]);
  return { lessons, skills, notes };
}

// Sample defaults apply only if quiz settings have not been seeded.
const questionLimit = "COALESCE((SELECT value::int FROM settings WHERE key = 'quiz_question_count'), 10)";

export async function questions(deps: TrainingDeps) {
  const { rows } = await deps.db.pool.query(`
    SELECT id, topic, question, options FROM quiz_questions
    WHERE is_active ORDER BY random() LIMIT ${questionLimit}`);
  return rows;
}

type AnswerKey = { id: number; correct_option: number; option_count: number };

export function gradeAnswers(answers: Attempt['answers'], keys: AnswerKey[], required: number) {
  if (keys.length !== answers.length || required !== answers.length) {
    throw badRequest('INVALID_ANSWERS', 'Answer all questions in the practice test.');
  }
  const byId = new Map(keys.map(row => [row.id, row]));
  const results = answers.map(({ questionId, option: chosen }) => {
    const question = byId.get(questionId);
    if (!question || chosen < 0 || chosen >= question.option_count) {
      throw badRequest('INVALID_ANSWERS', 'Choose one of the listed options for each question.');
    }
    byId.delete(questionId);
    return { questionId, chosen, correctOption: question.correct_option };
  });
  const score = results.filter(result => result.chosen === result.correctOption).length;
  return { score, total: results.length, results };
}

export async function submitAttempt(deps: TrainingDeps, actor: AuthUser, { answers }: Attempt) {
  if (!actor.learnerId) throw forbidden();
  const { pool } = deps.db;
  const { rows } = await pool.query<AnswerKey & { required: number }>(`
    SELECT id, correct_option, jsonb_array_length(options) AS option_count,
           (SELECT least(count(*)::int, ${questionLimit}) FROM quiz_questions WHERE is_active) AS required
    FROM quiz_questions WHERE is_active AND id = ANY($1::integer[])`, [answers.map(a => a.questionId)]);
  const graded = gradeAnswers(answers, rows, rows[0]?.required ?? 0);
  await pool.query(`
    INSERT INTO quiz_attempts (learner_id, total, score, answers, submitted_at)
    VALUES ($1, $2, $3, $4::jsonb, $5)`,
  [actor.learnerId, graded.total, graded.score, JSON.stringify(answers), clock.now()]);
  return graded;
}

export async function attempts(deps: TrainingDeps, actor: AuthUser, learnerId?: number) {
  if (actor.role === 'learner') {
    if (!actor.learnerId || (learnerId !== undefined && learnerId !== actor.learnerId)) throw forbidden();
    learnerId = actor.learnerId;
  }
  if (!learnerId) throw badRequest('LEARNER_REQUIRED', 'Choose a learner to see practice tests.');
  const { rows } = await deps.db.pool.query(`
    SELECT id, learner_id AS "learnerId", score, total, submitted_at AS "submittedAt"
    FROM quiz_attempts WHERE learner_id = $1 ORDER BY submitted_at DESC, id DESC`, [learnerId]);
  return rows.map(row => ({ ...row, submittedAt: isoIst(row.submittedAt) }));
}

export function readinessStatus(latestPercent: number | null, passMark: number) {
  if (latestPercent === null) return 'not_assessed';
  return latestPercent >= passMark ? 'ready' : 'not_ready';
}

export async function readiness(deps: TrainingDeps, { from, to }: ReadinessRange) {
  const { rows } = await deps.db.pool.query(`
    SELECT jsonb_build_object('id', a.id, 'fullName', a.full_name, 'learnerCode', a.learner_code) AS learner,
           e.ll_test_on AS "llTestOn", coalesce(q.attempts, 0)::int AS attempts,
           q.score * 100::float8 / q.total AS "latestPercent",
           coalesce((SELECT value::int FROM settings WHERE key = 'quiz_ready_percent'), 80) AS threshold
    FROM (SELECT DISTINCT learner_id, ll_test_on FROM enrolments WHERE ll_test_on BETWEEN $1 AND $2) e
    JOIN learners a ON a.id = e.learner_id
    LEFT JOIN LATERAL (
      SELECT score, total, count(*) OVER () AS attempts
      FROM quiz_attempts WHERE learner_id = a.id ORDER BY submitted_at DESC, id DESC LIMIT 1
    ) q ON true
    ORDER BY e.ll_test_on, a.full_name, a.id`, [from, to]);
  return rows.map(({ threshold, ...row }) => ({ ...row, status: readinessStatus(row.latestPercent, threshold) }));
}
