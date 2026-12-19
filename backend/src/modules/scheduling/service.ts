import { setTimeout as delay } from 'node:timers/promises';
import type { PoolClient } from 'pg';
import type { z } from 'zod';
import { clock } from '../../clock.js';
import type { Core } from '../../app.js';
import { pool, withTransaction } from '../../db/pool.js';
import { HttpError, badRequest, conflict, forbidden, notFound } from '../../lib/errors.js';
import { addDays, instantFromIst, istDate } from '../../lib/time.js';
import type { AuthUser } from '../../middleware/auth.js';
import { invoiceWriters } from '../finance/writers.js';
import { freeSlots, isLateCancellation, resourceHold, slotError, type VehicleType } from './availability.js';
import { getLesson } from './calendar.js';
import { clearLessonReminders, lessonNotice } from './notices.js';
import {
  exclusionConflict, lockLearnerIfFree, pickInstructor, pickVehicle, puneTimestamp,
  reserveVehicle, schedulingRules, slotData, type Period,
} from './resources.js';
import type { availabilityQuery, booking, trial } from './schemas.js';

type Requirements = { vehicleType: VehicleType; minutes: number; womanInstructor: boolean; learnerId?: number; pickup?: boolean };
type Enrolment = Requirements & {
  learnerId: number; courseId: number; pickupAddress: string; wantsPickup: boolean; includesPickup: boolean;
};

function checkOwner(actor: AuthUser, learnerId: number) {
  if (actor.role === 'learner' && actor.learnerId !== learnerId) throw forbidden();
}

async function enrolment(actor: AuthUser, id: number, client?: PoolClient) {
  const { rows: [row] } = await (client ?? pool).query<Enrolment>(
    `SELECT e.learner_id AS "learnerId",e.course_id AS "courseId",e.vehicle_type AS "vehicleType",
      e.wants_woman_instructor AS "womanInstructor",e.wants_pickup AS "wantsPickup",
      e.pickup_address AS "pickupAddress",c.lesson_minutes AS minutes,c.includes_pickup AS "includesPickup"
     FROM enrolments e JOIN courses c ON c.id=e.course_id WHERE e.id=$1` + (client ? ' FOR UPDATE OF e' : ''), [id],
  );
  if (!row) throw notFound();
  checkOwner(actor, row.learnerId);
  return row;
}

function trialRequirements(vehicleType: VehicleType, womanInstructor = false): Requirements {
  return { vehicleType, minutes: vehicleType === 'car' ? 45 : 30, womanInstructor };
}

async function openEnquiry(id: number, client?: PoolClient) {
  const { rows: [enquiry] } = await (client ?? pool).query<{
    learner_id: number; vehicle_type: VehicleType; status: string; pickup_address: string;
  }>(
    'SELECT learner_id,vehicle_type,status,pickup_address FROM enquiries WHERE id=$1' + (client ? ' FOR UPDATE' : ''), [id],
  );
  if (!enquiry) throw notFound();
  if (enquiry.status !== 'open') throw conflict('ENQUIRY_NOT_OPEN', 'This enquiry is no longer open.');
  return enquiry;
}

async function starts(day: string, req: Requirements, movingId?: number) {
  const { hours, pickupGap } = await schedulingRules(pool);
  const gap = req.pickup ? pickupGap : 0;
  const data = await slotData(pool, day, hours, req.learnerId, movingId, gap);
  return freeSlots(instantFromIst(day, 0), req.minutes, req.vehicleType, req.womanInstructor, data, clock.now(), gap);
}

export async function availability(actor: AuthUser, input: z.infer<typeof availabilityQuery>) {
  let req: Requirements;
  if (input.lessonId) {
    const lesson = await bookedLesson(actor, input.lessonId);
    req = moveRequirements(lesson);
  } else if (input.enrolmentId) {
    const course = await enrolment(actor, input.enrolmentId);
    req = { ...course, pickup: course.includesPickup && (input.pickup ?? course.wantsPickup) };
  } else {
    if (actor.role === 'learner') throw forbidden();
    const enquiry = input.enquiryId ? await openEnquiry(input.enquiryId) : undefined;
    req = { ...trialRequirements(enquiry?.vehicle_type ?? input.vehicleType!, input.womanInstructor),
      learnerId: enquiry?.learner_id, pickup: input.pickup };
  }
  const slots = await starts(input.date, req, input.lessonId);
  return { date: input.date, minutes: req.minutes, slots: slots.map(puneTimestamp) };
}

interface BookedLesson {
  learner_id: number;
  vehicle_type: VehicleType;
  instructor_id: number;
  vehicle_id: number;
  woman: boolean;
  pickup: boolean;
  pickup_address: string;
  starts_at: Date;
  ends_at: Date;
  needs_reschedule: boolean;
  status: string;
}

async function bookedLesson(actor: AuthUser, id: number, client?: PoolClient) {
  if (client) {
    await client.query('SELECT FROM enrolments WHERE id=(SELECT enrolment_id FROM lessons WHERE id=$1) FOR UPDATE', [id]);
  }
  const { rows: [lesson] } = await (client ?? pool).query<BookedLesson>(
    `SELECT l.*,v.vehicle_type,COALESCE(e.wants_woman_instructor,i.is_woman) AS woman
     FROM lessons l JOIN vehicles v ON v.id=l.vehicle_id JOIN instructors i ON i.id=l.instructor_id
     LEFT JOIN enrolments e ON e.id=l.enrolment_id WHERE l.id=$1` + (client ? ' FOR UPDATE OF l' : ''), [id],
  );
  if (!lesson) throw notFound();
  checkOwner(actor, lesson.learner_id);
  if (lesson.status !== 'booked') throw conflict('LESSON_NOT_BOOKED', 'This lesson is no longer booked.');
  return lesson;
}

type Request =
  | { kind: 'trial'; id: number; input: z.infer<typeof trial> }
  | { kind: 'course'; input: z.infer<typeof booking> }
  | { kind: 'move'; id: number; input: { startsAt: Date } };

type Assignment = Requirements & {
  learnerId: number; pickup: boolean; address: string;
  course?: Enrolment; instructorId?: number; vehicleId?: number;
  originalStart?: Date; flagged?: boolean;
};

async function lockRequest(client: PoolClient, actor: AuthUser, request: Request): Promise<Assignment> {
  if (request.kind === 'course') {
    const course = await enrolment(actor, request.input.enrolmentId, client);
    return { ...course, course, pickup: course.includesPickup && (request.input.pickup ?? course.wantsPickup),
      address: course.pickupAddress };
  }
  if (request.kind === 'trial') {
    const enquiry = await openEnquiry(request.id, client);
    return { ...trialRequirements(enquiry.vehicle_type, request.input.womanInstructor), learnerId: enquiry.learner_id,
      pickup: request.input.pickup ?? false, address: request.input.pickupAddress ?? enquiry.pickup_address };
  }
  return moveRequirements(await bookedLesson(actor, request.id, client));
}

function moveRequirements(lesson: BookedLesson): Assignment {
  return { learnerId: lesson.learner_id, vehicleType: lesson.vehicle_type, womanInstructor: lesson.woman,
    instructorId: lesson.instructor_id, vehicleId: lesson.vehicle_id, pickup: lesson.pickup, address: lesson.pickup_address,
    originalStart: lesson.starts_at, flagged: lesson.needs_reschedule,
    minutes: (lesson.ends_at.getTime() - lesson.starts_at.getTime()) / 60_000 };
}

async function billExtra(client: PoolClient, actor: AuthUser, input: z.infer<typeof booking>,
  course: Enrolment, pricePaise: number, now: Date) {
  const { loadModule } = await import('../../app.js');
  const records = await loadModule<Core['records']>('./db/records', ['lessonCounts']);
  if (!records) throw new HttpError(501, 'NOT_IMPLEMENTED', 'Lesson counts are unavailable.');
  const counts = await records.lessonCounts(client, input.enrolmentId);
  if (counts.bookable > 0) return false;
  if (!input.confirmExtra) throw conflict('EXTRA_LESSON_NEEDS_CONFIRMATION',
    'Confirm the extra lesson price before booking.', { pricePaise });
  await client.query('UPDATE enrolments SET extra_lessons=extra_lessons+1 WHERE id=$1', [input.enrolmentId]);
  const { createExtraLessonInvoice } = await invoiceWriters();
  await createExtraLessonInvoice(client, {
    learnerId: course.learnerId, enrolmentId: input.enrolmentId, courseId: course.courseId,
    pricePaise, createdBy: actor.id, issuedOn: istDate(now),
  });
  return true;
}

type Pair = Period & { instructorId: number; vehicleId: number };

async function saveLesson(client: PoolClient, actor: AuthUser, request: Request, assignment: Assignment,
  pair: Pair, extra: boolean, now: Date) {
  if (request.kind === 'move') {
    await client.query(`UPDATE lessons SET instructor_id=$2,vehicle_id=$3,starts_at=$4,ends_at=$5,
      needs_reschedule=false WHERE id=$1`, [request.id, pair.instructorId, pair.vehicleId, pair.startsAt, pair.endsAt]);
    if (assignment.originalStart?.getTime() !== pair.startsAt.getTime()) {
      await clearLessonReminders(client, request.id);
    }
    return request.id;
  }
  const enrolmentId = request.kind === 'course' ? request.input.enrolmentId : null;
  const { rows: [row] } = await client.query<{ id: number }>(
    `INSERT INTO lessons(learner_id,enrolment_id,kind,instructor_id,vehicle_id,starts_at,ends_at,
      pickup,pickup_address,created_by,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
    [assignment.learnerId, enrolmentId, extra ? 'extra' : request.kind, pair.instructorId, pair.vehicleId,
      pair.startsAt, pair.endsAt, assignment.pickup, assignment.pickup ? assignment.address : '', actor.id, now],
  );
  if (request.kind === 'trial') {
    await client.query("UPDATE enquiries SET status='trial_booked',wants_trial=true WHERE id=$1", [request.id]);
  }
  return row.id;
}

class SlotTaken extends Error {}
class LearnerBusy extends Error {}

async function schedule(actor: AuthUser, request: Request) {
  const { startsAt } = request.input;
  const day = istDate(startsAt);
  const movingId = request.kind === 'move' ? request.id : undefined;
  let requirements: Requirements | undefined;
  let learnerBusy = false;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      return await withTransaction(async (client: PoolClient) => {
        const assignment = await lockRequest(client, actor, request);
        requirements = assignment;
        const rules = await schedulingRules(client);
        const period = { startsAt, endsAt: new Date(startsAt.getTime() + assignment.minutes * 60_000) };
        const free = await lockLearnerIfFree(client, assignment.learnerId, period, { lessonId: movingId });
        const now = clock.now();
        const error = slotError(instantFromIst(day, 0), startsAt, assignment.minutes, rules.hours, now);
        if (error) throw badRequest(error, error === 'IN_THE_PAST' ? 'Choose a future time.' : 'Choose a time within school hours on the slot grid.');
        if (assignment.originalStart && isLateCancellation(actor.role, assignment.originalStart, now, rules.lateHours, assignment.flagged)) {
          throw conflict('TOO_LATE_TO_MOVE', 'It is too late to move this lesson.');
        }
        if (!free) throw new LearnerBusy();
        const hold = resourceHold(period, assignment.pickup ? rules.pickupGap : 0);
        const extra = request.kind === 'course' && await billExtra(client, actor, request.input, assignment.course!, rules.pricePaise, now);
        if (movingId) await client.query('DELETE FROM reservations WHERE lesson_id=$1', [movingId]);
        const instructorId = await pickInstructor(client, period, assignment.womanInstructor, rules.hours, assignment.instructorId, hold);
        if (!instructorId) throw new SlotTaken();
        const vehicleId = await pickVehicle(client, { ...period, learnerId: assignment.learnerId,
          vehicleType: assignment.vehicleType, preferredId: assignment.vehicleId }, hold);
        if (!vehicleId) throw new SlotTaken();
        const id = await saveLesson(client, actor, request, assignment, { instructorId, vehicleId, ...period }, extra, now);
        await client.query(
          `INSERT INTO reservations(lesson_id,instructor_id,learner_id,during) VALUES
             ($1,$2,NULL,tstzrange($3,$4,'[)')),
             ($1,NULL,$5,tstzrange($6,$7,'[)'))`,
          [id, instructorId, hold.startsAt, hold.endsAt, assignment.learnerId, startsAt, period.endsAt],
        );
        await reserveVehicle(client, vehicleId, hold, { lessonId: id });
        await lessonNotice(client, id, movingId ? 'moved' : 'booked', assignment.instructorId);
        return getLesson(client, id);
      });
    } catch (error) {
      if (error instanceof LearnerBusy) {
        learnerBusy = true;
        break;
      }
      if (!requirements || (!(error instanceof SlotTaken) && !exclusionConflict(error))) throw error;
      if (attempt < 3) await delay(50 + Math.floor(Math.random() * 101));
    }
  }
  const options = (await starts(day, requirements!, movingId)).filter(t => t >= startsAt);
  if (options.length < 5) options.push(...await starts(addDays(day, 1), requirements!, movingId));
  const details = { alternatives: options.slice(0, 5).map(puneTimestamp) };
  if (learnerBusy) throw conflict('LEARNER_BUSY', 'The learner already has a booking at that time.', details);
  throw conflict('SLOT_UNAVAILABLE', 'That time has just been taken.', details);
}

export function bookLesson(actor: AuthUser, input: z.infer<typeof booking>) {
  return schedule(actor, { kind: 'course', input });
}

export function bookTrial(actor: AuthUser, id: number, input: z.infer<typeof trial>) {
  return schedule(actor, { kind: 'trial', id, input });
}

export function moveLesson(actor: AuthUser, id: number, startsAt: Date) {
  return schedule(actor, { kind: 'move', id, input: { startsAt } });
}

export function cancelLesson(actor: AuthUser, id: number) {
  return withTransaction(async (client: PoolClient) => {
    const lesson = await bookedLesson(actor, id, client);
    const { lateHours } = await schedulingRules(client);
    const now = clock.now();
    const counted = isLateCancellation(actor.role, lesson.starts_at, now, lateHours, lesson.needs_reschedule);
    const status = counted ? 'cancelled_late' : 'cancelled';
    await client.query(`UPDATE lessons SET status=$2,cancelled_by=$3,cancelled_at=$4,
      needs_reschedule=false WHERE id=$1`, [id, status, actor.role === 'learner' ? 'learner' : 'school', now]);
    await client.query('DELETE FROM reservations WHERE lesson_id=$1', [id]);
    await clearLessonReminders(client, id);
    await lessonNotice(client, id, 'cancelled', undefined, actor.role !== 'learner');
    return { status, counted };
  });
}
