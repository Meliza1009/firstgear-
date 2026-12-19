import type { PoolClient } from 'pg';
import { addDays, clockToMinutes, instantFromIst, istDate, istMinutes } from '../../lib/time.js';
import {
  defaultHours, resourceHold, type Period, type Hours, type Instructor, type SlotData, type Vehicle, type VehicleType,
} from './availability.js';

type Reader = Pick<PoolClient, 'query'>;
export type { Period };
type VehicleWindow = Period & { vehicleType: VehicleType; learnerId: number };
export type VehicleRequest = VehicleWindow & { preferredId?: number };

export { isoIst as puneTimestamp } from '../../lib/time.js';

// The seed stores { start, end }. The timetable also uses ranges such as 06:00–13:00.
function shiftMinutes(shift: string | { start: string; end: string } | undefined,
  defaultStart: number, defaultEnd: number): [number, number] {
  if (shift == null) return [defaultStart, defaultEnd];
  const times = typeof shift === 'string' ? shift.trim().split(/\s*[-–]\s*/) : [shift.start, shift.end];
  if (times.length !== 2) throw new RangeError('Expected one shift start and end.');
  return [clockToMinutes(times[0]), clockToMinutes(times[1])];
}

export async function schedulingRules(client: Reader) {
  const { rows } = await client.query(
    `SELECT key,value FROM settings WHERE key=ANY($1::text[])`,
    [['opening_time', 'closing_time', 'slot_step_minutes', 'morning_shift', 'evening_shift',
      'pickup_gap_minutes', 'extra_lesson_price_paise', 'late_cancel_hours']],
  );
  const settings = Object.fromEntries(rows.map(({ key, value }) => [key, value]));
  const [morningStart, morningEnd] = shiftMinutes(
    settings.morning_shift, defaultHours.morningStart, defaultHours.morningEnd,
  );
  const [eveningStart, eveningEnd] = shiftMinutes(
    settings.evening_shift, defaultHours.eveningStart, defaultHours.eveningEnd,
  );
  const hours: Hours = {
    open: settings.opening_time ? clockToMinutes(settings.opening_time) : defaultHours.open,
    close: settings.closing_time ? clockToMinutes(settings.closing_time) : defaultHours.close,
    step: settings.slot_step_minutes ?? defaultHours.step,
    morningStart, morningEnd, eveningStart, eveningEnd,
  };
  return { hours, pickupGap: settings.pickup_gap_minutes ?? 15,
    lateHours: settings.late_cancel_hours ?? 3, pricePaise: settings.extra_lesson_price_paise ?? 45000 };
}

// Read learner holds, including tests without cars. Keep older lessons and tests
// without a learner reservation blocking their original times as well.
const commitments = `
  SELECT coalesce(lower(r.during),l.starts_at) AS "startsAt",coalesce(upper(r.during),l.ends_at) AS "endsAt"
    FROM lessons l LEFT JOIN reservations r ON r.lesson_id=l.id AND r.learner_id=l.learner_id
    WHERE l.learner_id=$1 AND l.id IS DISTINCT FROM $4 AND (l.status='booked' OR r.id IS NOT NULL)
      AND coalesce(r.during,tstzrange(l.starts_at,l.ends_at,'[)')) && tstzrange($2,$3,'[)')
  UNION ALL
  SELECT coalesce(lower(r.during),t.starts_at),coalesce(upper(r.during),t.ends_at)
    FROM driving_tests t LEFT JOIN reservations r ON r.driving_test_id=t.id AND r.learner_id=t.learner_id
    WHERE t.learner_id=$1 AND t.id IS DISTINCT FROM $5 AND (t.outcome='scheduled' OR r.id IS NOT NULL)
      AND coalesce(r.during,tstzrange(t.starts_at,t.ends_at,'[)')) && tstzrange($2,$3,'[)')`;

async function lockLearner(client: PoolClient, learnerId: number) {
  await client.query('SELECT FROM learners WHERE id=$1 FOR NO KEY UPDATE', [learnerId]);
}

export async function lockLearnerIfFree(client: PoolClient, learnerId: number, period: Period,
  except: { lessonId?: number; drivingTestId?: number } = {}) {
  await lockLearner(client, learnerId);
  const busy = await client.query(commitments, [learnerId, period.startsAt, period.endsAt, except.lessonId, except.drivingTestId]);
  return busy.rowCount === 0;
}

export async function slotData(client: Reader, day: string, hours: Hours,
  learnerId?: number, lessonId?: number, gapMinutes = 0): Promise<SlotData> {
  const from = instantFromIst(day, 0);
  const to = instantFromIst(addDays(day, 1), 0);
  // Pick-up travel can overlap a hold that falls entirely on an adjacent Pune day.
  const window = resourceHold({ startsAt: from, endsAt: to }, gapMinutes);
  const learnerBlocks = learnerId
    ? (await client.query<Period>(commitments, [learnerId, from, to, lessonId, null])).rows : [];
  const { rows: teachers } = await client.query<Omit<Instructor, 'blocks'>>(
    `SELECT id, is_active AS "isActive", is_woman AS "isWoman",
            works_morning AS "worksMorning", works_evening AS "worksEvening" FROM instructors WHERE is_active`,
  );
  const { rows: fleet } = await client.query<Omit<Vehicle, 'blocks'>>(
    'SELECT id, is_active AS "isActive", vehicle_type AS "vehicleType", insurance_expires_on AS "insuranceExpiresOn" FROM vehicles WHERE is_active',
  );
  const instructors = new Map<number, Instructor>(teachers.map(i => [i.id, { ...i, blocks: [] }]));
  const vehicles = new Map<number, Vehicle>(fleet.map(v => [v.id, { ...v, blocks: [] }]));
  const { rows } = await client.query(
    `SELECT instructor_id,vehicle_id,lower(during) AS "startsAt",upper(during) AS "endsAt",true AS reservation
       FROM reservations WHERE learner_id IS NULL AND during && tstzrange($1,$2,'[)') AND ($3::int IS NULL OR lesson_id IS DISTINCT FROM $3)
     UNION ALL SELECT instructor_id,NULL,starts_at,ends_at,false FROM instructor_absences
       WHERE starts_at < $2 AND ends_at > $1
     UNION ALL SELECT NULL,vehicle_id,starts_at,ends_at,false FROM vehicle_unavailability
       WHERE starts_at < $2 AND (ends_at IS NULL OR ends_at > $1)`,
    [window.startsAt, window.endsAt, lessonId],
  );
  for (const row of rows) {
    const resource = row.vehicle_id ? vehicles.get(row.vehicle_id) : instructors.get(row.instructor_id);
    resource?.blocks.push({ startsAt: row.startsAt, endsAt: row.endsAt, reservation: row.reservation });
  }
  return { hours, learnerBlocks, instructors: [...instructors.values()], vehicles: [...vehicles.values()] };
}

const instructorFree = `i.is_active AND (NOT $3::boolean OR i.is_woman)
  AND ((i.works_morning AND i.works_evening)
    OR (i.works_morning AND $4::int >= $6::int AND $5::int <= $7::int)
    OR (i.works_evening AND $4::int >= $8::int AND $5::int <= $9::int))
  AND NOT EXISTS (SELECT FROM instructor_absences a
    WHERE a.instructor_id=i.id AND a.starts_at < $2 AND a.ends_at > $1)
  AND NOT EXISTS (SELECT FROM reservations r
    WHERE r.instructor_id=i.id AND r.during && tstzrange($10,$11,'[)'))`;

export async function pickInstructor(client: PoolClient, period: Period, woman: boolean, hours: Hours,
  preferredId?: number, hold: Period = period) {
  const { startsAt, endsAt } = period;
  const day = istDate(startsAt);
  const args = [startsAt, endsAt, woman, istMinutes(startsAt), istMinutes(endsAt),
    hours.morningStart, hours.morningEnd, hours.eveningStart, hours.eveningEnd, hold.startsAt, hold.endsAt];
  const { rows: [candidate] } = await client.query<{ id: number }>(
    `SELECT i.id FROM instructors i WHERE ${instructorFree}
      ORDER BY (i.id=$12) DESC, (SELECT count(*) FROM reservations r
        WHERE r.instructor_id=i.id AND r.during && tstzrange($13,$14,'[)')), i.id
      LIMIT 1 FOR UPDATE OF i SKIP LOCKED`,
    [...args, preferredId, instantFromIst(day, 0), instantFromIst(addDays(day, 1), 0)],
  );
  if (!candidate) return null;
  // A resource may have been booked or blocked after the first statement took its snapshot.
  const check = await client.query(`SELECT FROM instructors i WHERE i.id=$12 AND ${instructorFree}`, [...args, candidate.id]);
  return check.rowCount ? candidate.id : null;
}

const vehicleFree = `v.is_active AND v.vehicle_type=$3
  AND (v.insurance_expires_on IS NULL OR v.insurance_expires_on >= ($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date)
  AND NOT EXISTS (SELECT FROM vehicle_unavailability u WHERE u.vehicle_id=v.id
    AND u.starts_at < $2 AND (u.ends_at IS NULL OR u.ends_at > $1))
  AND NOT EXISTS (SELECT FROM reservations r
    WHERE r.vehicle_id=v.id AND r.during && tstzrange($5,$6,'[)')
      AND ($4::int IS NULL OR r.driving_test_id IS DISTINCT FROM $4))`;

const practiceMinutes = `(SELECT COALESCE(SUM(l.actual_minutes),0)::int FROM lessons l
  WHERE l.learner_id=$7 AND l.vehicle_id=v.id AND l.status='completed')`;

export async function rankTestCars(client: PoolClient, input: VehicleWindow & { excludeTestId?: number }) {
  // Licensing ranks before locking the selected vehicle, then ranks again on
  // the same client. Acquire the learner first, just as for lessons and trials.
  await lockLearner(client, input.learnerId);
  const { rows } = await client.query<{ vehicleId: number; label: string; practiceMinutes: number; free: boolean }>(
    `SELECT v.id AS "vehicleId",v.label,${practiceMinutes} AS "practiceMinutes",(${vehicleFree}) AS free
       FROM vehicles v WHERE v.is_active AND v.vehicle_type=$3 ORDER BY "practiceMinutes" DESC,v.id`,
    [input.startsAt, input.endsAt, input.vehicleType, input.excludeTestId, input.startsAt, input.endsAt, input.learnerId],
  );
  return rows;
}

export async function vehicleAvailable(client: Reader, vehicleId: number, type: VehicleType, period: Period, hold: Period = period) {
  const result = await client.query(`SELECT FROM vehicles v WHERE v.id=$7 AND ${vehicleFree}`,
    [period.startsAt, period.endsAt, type, null, hold.startsAt, hold.endsAt, vehicleId]);
  return result.rowCount === 1;
}

export async function pickVehicle(client: PoolClient, input: VehicleRequest, hold: Period = input) {
  const { startsAt, endsAt, vehicleType, learnerId, preferredId } = input;
  const { rows: [candidate] } = await client.query<{ id: number }>(
    `SELECT v.id FROM vehicles v WHERE ${vehicleFree}
     ORDER BY (v.id=$8) DESC,${practiceMinutes} DESC,v.id LIMIT 1 FOR UPDATE OF v SKIP LOCKED`,
    [startsAt, endsAt, vehicleType, null, hold.startsAt, hold.endsAt, learnerId, preferredId],
  );
  return candidate && await vehicleAvailable(client, candidate.id, vehicleType, input, hold) ? candidate.id : null;
}

export async function reserveVehicle(client: PoolClient, id: number, period: Period,
  target: { lessonId: number } | { drivingTestId: number }) {
  await client.query(
    `INSERT INTO reservations(vehicle_id,during,lesson_id,driving_test_id) VALUES ($1,tstzrange($2,$3,'[)'),$4,$5)`,
    [id, period.startsAt, period.endsAt, 'lessonId' in target ? target.lessonId : null,
      'drivingTestId' in target ? target.drivingTestId : null],
  );
}

export function exclusionConflict(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23P01';
}
