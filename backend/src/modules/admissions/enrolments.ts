import type { PoolClient } from 'pg';
import type { AuthUser } from '../../app.js';
import { clock } from '../../clock.js';
import { badRequest, conflict, notFound } from '../../lib/errors.js';
import { isoIst } from '../../lib/time.js';
import { type Admissions, checkAccess, getLearner, lockEnquiry, mapEmailConflict } from './service.js';
import type { EditEnrolment, Enrol } from './schemas.js';

const enrolmentColumns = `id, learner_id AS "learnerId", enquiry_id AS "enquiryId", course_id AS "courseId",
  vehicle_type AS "vehicleType", lessons_purchased AS "lessonsPurchased", extra_lessons AS "extraLessons",
  wants_pickup AS "wantsPickup", pickup_address AS "pickupAddress", wants_woman_instructor AS "wantsWomanInstructor",
  ll_test_on AS "llTestOn", status, enrolled_at AS "enrolledAt", form_text AS "formText", signed_at AS "signedAt"`;

function formatEnrolment(row: { enrolledAt: Date; signedAt: Date | null }) {
  return { ...row, enrolledAt: isoIst(row.enrolledAt), signedAt: row.signedAt && isoIst(row.signedAt) };
}

type Login = { email: string; temporaryPassword: string };

async function createLogin(client: PoolClient, password: Admissions['password'], role: 'learner' | 'parent',
  person: { fullName: string; email: string; phone?: string }, now: Date) {
  const temporaryPassword = password.temporaryPassword();
  const hash = await password.hashPassword(temporaryPassword);
  const { rows } = await client.query<{ id: number }>(`INSERT INTO users
    (full_name, phone, email, password_hash, role, created_at) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
  [person.fullName, person.phone ?? '', person.email, hash, role, now]);
  return { id: rows[0].id, login: { email: person.email, temporaryPassword } };
}

async function linkParent(client: PoolClient, password: Admissions['password'], learnerId: number,
  parent: NonNullable<Enrol['parent']>, now: Date) {
  const { rows } = await client.query(
    'SELECT id, role, is_active FROM users WHERE lower(email) = lower($1)', [parent.email]);
  const existing = rows[0];
  if (existing && (existing.role !== 'parent' || !existing.is_active)) {
    throw conflict('EMAIL_IN_USE', 'That email is already in use.');
  }
  const created = existing ? undefined : await createLogin(client, password, 'parent', parent, now);
  // The payment flag belongs to the learner/parent pair across all courses.
  await client.query(`INSERT INTO learner_parents (learner_id, parent_user_id, pays_for_course)
    VALUES ($1, $2, coalesce($3, false))
    ON CONFLICT (learner_id, parent_user_id) DO UPDATE SET
      pays_for_course = learner_parents.pays_for_course OR excluded.pays_for_course`,
  [learnerId, created?.id ?? existing.id, parent.paysForCourse]);
  return created?.login;
}

type Course = {
  name: string;
  includes_pickup: boolean;
  lesson_minutes: number;
  price_paise: number;
} & (
  | { priced_per_lesson: true }
  | { priced_per_lesson: false; vehicle_type: 'car' | 'scooter'; lessons_included: number }
);

function validatePickup(included: boolean, requested: boolean) {
  if (requested && !included) throw badRequest('PICKUP_NOT_INCLUDED', 'This course does not include pick-up.');
}

export function courseChoices(course: Course, input: Enrol) {
  validatePickup(course.includes_pickup, input.wantsPickup);
  if (course.priced_per_lesson) {
    if (!input.lessonsPurchased || !input.vehicleType) {
      throw badRequest('BAD_COURSE', 'Choose a vehicle type and number of refresher lessons.');
    }
    if (input.lessonsPurchased > Math.floor(2147483647 / course.price_paise)) {
      throw badRequest('BAD_COURSE', 'Choose fewer refresher lessons.');
    }
    return { vehicle: input.vehicleType, lessons: input.lessonsPurchased };
  }
  if (input.lessonsPurchased !== undefined || input.vehicleType !== undefined) {
    throw badRequest('BAD_COURSE', 'Only Refresher lets you choose the vehicle and number of lessons.');
  }
  return { vehicle: course.vehicle_type, lessons: course.lessons_included };
}

type Target = { enquiryId: number } | { learnerId: number };

export function enrol(deps: Admissions, actor: AuthUser, target: Target, input: Enrol) {
  return deps.db.withTransaction(async client => {
    let learnerId: number;
    let enquiryAddress = '';
    if ('enquiryId' in target) {
      const enquiry = await lockEnquiry(client, target.enquiryId);
      if (enquiry.status === 'closed') throw conflict('ENQUIRY_CLOSED', 'This enquiry is closed.');
      learnerId = enquiry.learner_id;
      enquiryAddress = enquiry.pickup_address;
    } else {
      learnerId = target.learnerId;
    }
    const learner = await getLearner(client, learnerId, true);
    const birthDate = input.dateOfBirth ?? learner.dateOfBirth;
    if (!birthDate) {
      throw badRequest('VALIDATION_ERROR', 'Enter a date of birth before enrolling.', [
        { path: 'dateOfBirth', message: 'Enter the learner’s date of birth.' },
      ]);
    }
    if (birthDate !== learner.dateOfBirth) {
      await client.query('UPDATE learners SET date_of_birth = $2 WHERE id = $1', [learnerId, birthDate]);
    }
    const pickupAddress = input.wantsPickup ? input.pickupAddress || enquiryAddress || learner.address : '';
    const courses = await client.query<Course>(`SELECT name, priced_per_lesson, price_paise, vehicle_type,
      lessons_included, lesson_minutes, includes_pickup FROM courses WHERE id = $1`, [input.courseId]);
    const course = courses.rows[0];
    if (!course) throw badRequest('BAD_COURSE', 'Choose an existing course.');
    const { vehicle, lessons } = courseChoices(course, input);
    const now = clock.now();

    let learnerLogin: Login | null = null;
    if (learner.userId) {
      const login = await client.query('SELECT id FROM users WHERE id = $1 AND lower(email) = lower($2)',
        [learner.userId, input.learnerEmail]);
      if (!login.rowCount) throw badRequest('LEARNER_EMAIL', 'Use the learner’s existing sign-in email.');
    } else {
      const created = await createLogin(client, deps.password, 'learner', {
        fullName: learner.fullName, phone: learner.phone, email: input.learnerEmail,
      }, now);
      learnerLogin = created.login;
      await client.query('UPDATE learners SET user_id = $2, email = $3 WHERE id = $1',
        [learnerId, created.id, input.learnerEmail]);
    }
    const parentLogin = input.parent && await linkParent(client, deps.password, learnerId, input.parent, now);

    // The learner sees this exact snapshot even if course or contact details change later.
    const formText = `I, ${learner.fullName} (${learner.learnerCode}), enrol in ${course.name} at FirstGear `
      + `for ${lessons} ${vehicle} lessons of ${course.lesson_minutes} minutes each.`;
    const enquiryId = 'enquiryId' in target ? target.enquiryId : null;
    const { rows } = await client.query(`INSERT INTO enrolments
      (learner_id, course_id, enquiry_id, vehicle_type, lessons_purchased, wants_pickup, pickup_address,
       wants_woman_instructor, form_text, enrolled_at, created_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING ${enrolmentColumns}`,
    [learnerId, input.courseId, enquiryId, vehicle, lessons, input.wantsPickup, pickupAddress,
      input.wantsWomanInstructor, formText, now, actor.id]);

    const invoice = await deps.invoice.createEnrolmentInvoice(client, {
      learnerId, enrolmentId: rows[0].id, courseId: input.courseId, lessonsPurchased: lessons,
      governmentFees: input.governmentFees, createdBy: actor.id, now,
    });
    if (enquiryId) {
      await client.query("UPDATE enquiries SET status = 'enrolled' WHERE id = $1", [enquiryId]);
    }
    return { enrolment: formatEnrolment(rows[0]), invoice, learnerLogin, parentLogin };
  }).catch(mapEmailConflict);
}

export async function getEnrolment({ db, records }: Admissions, actor: AuthUser, id: number) {
  const { rows } = await db.pool.query(`SELECT ${enrolmentColumns} FROM enrolments WHERE id = $1`, [id]);
  if (!rows.length) throw notFound();
  checkAccess(actor, rows[0].learnerId);
  const counts = await records.lessonCounts(db.pool, id);
  const sessions = await db.pool.query(`SELECT id, kind, attended_on AS "attendedOn" FROM course_sessions
    WHERE enrolment_id = $1 ORDER BY attended_on, id`, [id]);
  return { ...formatEnrolment(rows[0]), counts, sessions: sessions.rows };
}

export function editEnrolment({ db }: Admissions, id: number, input: EditEnrolment) {
  return db.withTransaction(async client => {
    const current = await client.query(`SELECT e.wants_pickup, e.pickup_address, c.includes_pickup
      FROM enrolments e JOIN courses c ON c.id = e.course_id WHERE e.id = $1 FOR UPDATE OF e`, [id]);
    if (!current.rows.length) throw notFound();
    const row = current.rows[0];
    const pickup = input.wantsPickup ?? row.wants_pickup;
    const address = input.pickupAddress ?? row.pickup_address;
    validatePickup(row.includes_pickup, pickup);
    const { rows } = await client.query(`UPDATE enrolments SET ll_test_on = coalesce($2, ll_test_on),
      wants_pickup = $3, pickup_address = $4, wants_woman_instructor = coalesce($5, wants_woman_instructor)
      WHERE id = $1 RETURNING ${enrolmentColumns}`, [id, input.llTestOn, pickup, address, input.wantsWomanInstructor]);
    return formatEnrolment(rows[0]);
  });
}
