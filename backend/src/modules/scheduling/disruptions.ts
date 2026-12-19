import type { PoolClient } from 'pg';
import { clock } from '../../clock.js';
import { pool, withTransaction } from '../../db/pool.js';
import { conflict, notFound } from '../../lib/errors.js';
import { notify } from '../../lib/notify.js';
import type { AuthUser } from '../../middleware/auth.js';
import type { VehicleType } from './availability.js';
import { clearLessonReminders } from './notices.js';
import {
  exclusionConflict, pickInstructor, pickVehicle, puneTimestamp, schedulingRules, type Period,
} from './resources.js';

type Resource = 'vehicle' | 'instructor';
type Block = { id: number; startsAt: Date; endsAt: Date | null };
type Event = { id: number; enrolmentId: number | null; test: boolean };
type Booking = Period & {
  holdStart: Date;
  holdEnd: Date;
  learnerId: number;
  learnerName: string;
  learnerPhone: string;
  learnerUserId: number | null;
  vehicleType: VehicleType;
  vehicleLabel: string;
  instructorName: string | null;
  instructorUserId: number | null;
  woman: boolean;
};

async function notifyOffice(client: PoolClient, kind: string, title: string, body: string, link?: string, dedupeKey?: string) {
  const { rows } = await client.query("SELECT id FROM users WHERE is_active AND role IN ('office','owner')");
  for (const { id } of rows) await notify(client, { userId: id, kind, title, body, link, dedupeKey });
}

function timestamps<T extends Block>(block: T) {
  return { ...block, startsAt: puneTimestamp(block.startsAt), endsAt: block.endsAt && puneTimestamp(block.endsAt) };
}

const vehicleFields = 'id, vehicle_id AS "vehicleId", kind, starts_at AS "startsAt", ends_at AS "endsAt", note';
const vehicleBlocked = `EXISTS (SELECT FROM vehicle_unavailability u WHERE u.vehicle_id=b.vehicle_id
  AND u.starts_at < b.ends_at AND (u.ends_at IS NULL OR u.ends_at > b.starts_at))`;
const instructorBlocked = `EXISTS (SELECT FROM instructor_absences a WHERE a.instructor_id=b.instructor_id
  AND a.starts_at < b.ends_at AND a.ends_at > b.starts_at)`;

async function vehicleBlock(actor: AuthUser, vehicleId: number, kind: 'breakdown' | 'garage',
  note: string, window?: Period) {
  const block = await withTransaction(async (client: PoolClient) => {
    const { rows: [vehicle] } = await client.query('SELECT label FROM vehicles WHERE id=$1 FOR UPDATE', [vehicleId]);
    if (!vehicle) throw notFound();
    if (kind === 'breakdown') {
      const existing = await client.query(
        'SELECT FROM vehicle_unavailability WHERE vehicle_id=$1 AND ends_at IS NULL', [vehicleId]);
      if (existing.rowCount) throw conflict('ALREADY_UNAVAILABLE', 'This vehicle is already out of service.');
    }
    const now = clock.now();
    const { rows: [entry] } = await client.query<Block & { vehicleId: number; kind: string; note: string }>(
      `INSERT INTO vehicle_unavailability(vehicle_id, kind, starts_at, ends_at, note, reported_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${vehicleFields}`,
      [vehicleId, kind, window?.startsAt ?? now, window?.endsAt ?? null, note, actor.id, now]);
    if (kind === 'breakdown') {
      await notifyOffice(client, 'breakdown', 'Vehicle breakdown', `${vehicle.label} is out of service. ${note}`.trim(),
        `/office/fleet/${vehicleId}`);
    }
    return entry;
  });
  return { unavailability: timestamps(block), ...await recover('vehicle', vehicleId, block, actor.role === 'instructor') };
}

export function reportBreakdown(actor: AuthUser, vehicleId: number, input: { note?: string }) {
  return vehicleBlock(actor, vehicleId, 'breakdown', input.note ?? '');
}

export function reportGarage(actor: AuthUser, vehicleId: number, input: Period & { note?: string }) {
  return vehicleBlock(actor, vehicleId, 'garage', input.note ?? '', input);
}

export async function reportAbsence(actor: AuthUser, instructorId: number, input: Period & { reason?: string }) {
  const block = await withTransaction(async (client: PoolClient) => {
    const instructor = await client.query('SELECT FROM instructors WHERE id=$1 FOR UPDATE', [instructorId]);
    if (!instructor.rowCount) throw notFound();
    const { rows: [entry] } = await client.query<Block & { instructorId: number; reason: string }>(
      `INSERT INTO instructor_absences(instructor_id, starts_at, ends_at, reason, created_by, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       RETURNING id, instructor_id AS "instructorId", starts_at AS "startsAt", ends_at AS "endsAt", reason`,
      [instructorId, input.startsAt, input.endsAt, input.reason ?? '', actor.id, clock.now()]);
    return entry;
  });
  return { absence: timestamps(block), ...await recover('instructor', instructorId, block) };
}

// Commit the block before examining its bookings. Each affected booking can then
// be moved or cancelled independently while earlier ones are being processed.
async function recover(resource: Resource, resourceId: number, block: Block, alertOffice = false) {
  const { rows } = await pool.query<Event>(
    `SELECT id, enrolment_id AS "enrolmentId", false AS test, starts_at
       FROM lessons WHERE status='booked' AND ${resource}_id=$1
         AND tstzrange(starts_at,ends_at,'[)') && tstzrange($2,$3,'[)')
     UNION ALL
     SELECT id, enrolment_id, true, starts_at
       FROM driving_tests WHERE $4 AND outcome='scheduled' AND vehicle_id=$1
         AND tstzrange(starts_at,ends_at,'[)') && tstzrange($2,$3,'[)')
     ORDER BY starts_at, test, id`,
    [resourceId, block.startsAt, block.endsAt, resource === 'vehicle']);
  const moved = [];
  const needsReschedule = [];
  for (const event of rows) {
    const attempt = (canSwap: boolean) => withTransaction((client: PoolClient) =>
      recoverOne(client, event, resource, resourceId, block.id, canSwap, alertOffice));
    const result = await attempt(true).catch((error: unknown) => {
      if (!exclusionConflict(error)) throw error;
      // The losing swap was rolled back. Re-lock and flag only if still affected.
      return attempt(false);
    });
    if (!result) continue;
    if ('reason' in result) needsReschedule.push(result);
    else moved.push(result);
  }
  return { moved, needsReschedule };
}

async function lockBooking(client: PoolClient, event: Event, resource: Resource, resourceId: number) {
  if (event.enrolmentId !== null) {
    await client.query('SELECT FROM enrolments WHERE id=$1 FOR UPDATE', [event.enrolmentId]);
  }
  // For trials the original instructor is the only available record of a
  // possible woman-instructor requirement. Preserve it on substitution.
  const { rows: [booking] } = await client.query<Booking>(
    `SELECT b.starts_at AS "startsAt", b.ends_at AS "endsAt", b.learner_id AS "learnerId",
            lower(r.during) AS "holdStart", upper(r.during) AS "holdEnd",
            l.user_id AS "learnerUserId", l.full_name AS "learnerName", l.phone AS "learnerPhone",
            v.vehicle_type AS "vehicleType", v.label AS "vehicleLabel",
            u.full_name AS "instructorName", u.id AS "instructorUserId",
            coalesce(e.wants_woman_instructor, i.is_woman, false) AS woman
       FROM ${event.test ? 'driving_tests' : 'lessons'} b
       JOIN reservations r ON r.${event.test ? 'driving_test_id' : 'lesson_id'}=b.id AND r.${resource}_id=$2
       JOIN learners l ON l.id=b.learner_id
       JOIN vehicles v ON v.id=b.vehicle_id
       LEFT JOIN enrolments e ON e.id=b.enrolment_id
       LEFT JOIN instructors i ON ${event.test ? 'false' : 'i.id=b.instructor_id'}
       LEFT JOIN users u ON u.id=i.user_id
      WHERE b.id=$1 AND b.${resource}_id=$2 AND ${event.test ? "b.outcome='scheduled'" : "b.status='booked'"}
      FOR UPDATE OF b`, [event.id, resourceId]);
  return booking;
}

async function recoverOne(client: PoolClient, event: Event, resource: Resource, resourceId: number,
  blockId: number, canSwap: boolean, alertOffice: boolean) {
  const b = await lockBooking(client, event, resource, resourceId);
  if (!b) return;
  const vehicle = resource === 'vehicle';
  const table = event.test ? 'driving_tests' : 'lessons';
  const active = await client.query(
    `SELECT FROM ${vehicle ? 'vehicle_unavailability' : 'instructor_absences'}
      WHERE id=$1 AND ${resource}_id=$2 AND starts_at < $4 AND (ends_at IS NULL OR ends_at > $3)`,
    [blockId, resourceId, b.startsAt, b.endsAt]);
  if (!active.rowCount) return;

  const contact = {
    ...(event.test ? { drivingTestId: event.id } : { lessonId: event.id }),
    startsAt: puneTimestamp(b.startsAt), learnerName: b.learnerName, learnerPhone: b.learnerPhone,
  };
  const appointment = `${event.test ? 'Driving test' : 'Lesson'} on ${contact.startsAt.slice(0, 10)} at ${contact.startsAt.slice(11, 16)}`;
  const from = vehicle ? b.vehicleLabel : b.instructorName;
  // Preserve the hold that was booked, even if the configured travel gap has changed.
  const hold = { startsAt: b.holdStart, endsAt: b.holdEnd };
  const replacement = canSwap && (vehicle
    ? await pickVehicle(client, b, hold)
    : await pickInstructor(client, b, b.woman, (await schedulingRules(client)).hours, undefined, hold));

  async function flag(reason: string, unavailable: string) {
    if (!event.test) await clearLessonReminders(client, event.id);
    if (b.learnerUserId) {
      await notify(client, { userId: b.learnerUserId, kind: 'reschedule', title: 'Please choose another time',
        body: `${appointment} needs to move because ${unavailable} is unavailable.` });
    }
    await notifyOffice(client, 'reschedule', 'Please contact the learner',
      `${appointment} for ${b.learnerName} (${b.learnerPhone}). ${reason}.`,
      vehicle ? `/office/fleet/${resourceId}` : '/office');
    return { ...contact, reason };
  }

  if (!replacement) {
    await client.query(`UPDATE ${table} SET needs_reschedule=true WHERE id=$1`, [event.id]);
    return flag(`No free ${vehicle ? b.vehicleType : 'instructor'} at that time`, from!);
  }

  const swapped = await client.query(
    `UPDATE reservations SET ${resource}_id=$1 WHERE ${event.test ? 'driving_test_id' : 'lesson_id'}=$2
       AND ${resource}_id=$3`, [replacement, event.id, resourceId]);
  if (swapped.rowCount !== 1) throw new Error('The booking is missing its reservation.');
  // A concurrent breakdown and absence may both affect this lesson.
  const otherBlocked = event.test ? 'false' : vehicle ? instructorBlocked : vehicleBlocked;
  const { rows: [updated] } = await client.query(
    `UPDATE ${table} b SET ${resource}_id=$1, needs_reschedule=${otherBlocked}
      WHERE b.id=$2 RETURNING needs_reschedule`, [replacement, event.id]);
  if (updated.needs_reschedule) {
    const unavailable = vehicle ? b.instructorName! : b.vehicleLabel;
    return flag(`${unavailable} is still unavailable at that time`, unavailable);
  }
  const { rows: [next] } = await client.query(vehicle
    ? 'SELECT label FROM vehicles WHERE id=$1'
    : 'SELECT u.full_name AS label, u.id FROM instructors i JOIN users u ON u.id=i.user_id WHERE i.id=$1',
  [replacement]);
  const body = `${appointment} changed from ${from} to ${next.label}. The time is unchanged.`;
  for (const userId of [b.learnerUserId, b.instructorUserId, next.id]) {
    if (userId) await notify(client, { userId, kind: 'reassigned', title: 'Booking updated', body });
  }
  if (alertOffice) {
    // The desk needs the same contacts as the instructor who reported the breakdown.
    await notifyOffice(client, 'vehicle_moved', `${b.learnerName} · ${b.learnerPhone}`, body,
      `/office/fleet/${resourceId}`, `breakdown:${blockId}:${event.test ? 'test' : 'lesson'}:${event.id}`);
  }
  return { ...contact, from, to: next.label };
}

// Lock future bookings before their resource. A concurrent recovery will either
// finish first or see that the block has ended when it rechecks the booking.
async function lockFuture(client: PoolClient, resource: Resource, id: number, now: Date) {
  await client.query(`SELECT FROM lessons WHERE ${resource}_id=$1 AND starts_at >= $2
                       AND status='booked' ORDER BY id FOR UPDATE`, [id, now]);
  if (resource === 'vehicle') {
    await client.query(`SELECT FROM driving_tests WHERE vehicle_id=$1 AND starts_at >= $2
                         AND outcome='scheduled' ORDER BY id FOR UPDATE`, [id, now]);
  }
  const row = await client.query(`SELECT FROM ${resource}s WHERE id=$1 FOR UPDATE`, [id]);
  if (!row.rowCount) throw notFound();
}

async function clearFlags(client: PoolClient, resource: Resource, id: number, now: Date) {
  await client.query(
    `UPDATE lessons b SET needs_reschedule=false WHERE b.${resource}_id=$1 AND b.starts_at >= $2
       AND b.status='booked' AND b.needs_reschedule AND NOT ${vehicleBlocked} AND NOT ${instructorBlocked}`, [id, now]);
  if (resource === 'vehicle') {
    await client.query(
      `UPDATE driving_tests b SET needs_reschedule=false WHERE b.vehicle_id=$1 AND b.starts_at >= $2
         AND b.outcome='scheduled' AND b.needs_reschedule AND NOT ${vehicleBlocked}`, [id, now]);
  }
}

export async function restoreVehicle(vehicleId: number) {
  return withTransaction(async (client: PoolClient) => {
    const now = clock.now();
    await lockFuture(client, 'vehicle', vehicleId, now);
    // With a frozen demo clock both actions can occur at the same instant.
    // Keep a positive interval ending exactly now, so the vehicle is free now.
    const { rows: [block] } = await client.query<Block & { vehicleId: number; kind: string; note: string }>(
      `UPDATE vehicle_unavailability SET ends_at=$2, starts_at=least(starts_at, $2::timestamptz - interval '1 millisecond')
       WHERE vehicle_id=$1 AND kind='breakdown' AND ends_at IS NULL RETURNING ${vehicleFields}`,
      [vehicleId, now]);
    if (!block) throw conflict('NOT_UNAVAILABLE', 'This vehicle has no open breakdown.');
    await clearFlags(client, 'vehicle', vehicleId, now);
    return timestamps(block);
  });
}

export async function deleteAbsence(instructorId: number, absenceId: number) {
  await withTransaction(async (client: PoolClient) => {
    const now = clock.now();
    await lockFuture(client, 'instructor', instructorId, now);
    const result = await client.query('DELETE FROM instructor_absences WHERE id=$1 AND instructor_id=$2',
      [absenceId, instructorId]);
    if (!result.rowCount) throw notFound();
    await clearFlags(client, 'instructor', instructorId, now);
  });
}

export async function deleteGarage(id: number) {
  await withTransaction(async client => {
    const vehicle = await client.query(
      "SELECT vehicle_id FROM vehicle_unavailability WHERE id=$1 AND kind='garage'", [id]);
    if (!vehicle.rowCount) throw notFound();
    const vehicleId: number = vehicle.rows[0].vehicle_id;
    const now = clock.now();
    await lockFuture(client, 'vehicle', vehicleId, now);
    const result = await client.query(
      "DELETE FROM vehicle_unavailability WHERE id=$1 AND kind='garage' AND starts_at > $2", [id, now]);
    if (!result.rowCount) throw conflict('ALREADY_STARTED', 'This garage visit has already started.');
    await clearFlags(client, 'vehicle', vehicleId, now);
  });
}
