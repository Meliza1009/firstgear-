import type { PoolClient } from 'pg';
import { clock } from '../../clock.js';
import { pool, withTransaction } from '../../db/pool.js';
import { conflict, HttpError, notFound } from '../../lib/errors.js';
import { puneTimestamp } from '../scheduling/resources.js';
import { traceFine, type Lesson, type TestDrive } from './fines.js';
import type { Assignment, Fine, Fuel, Paper, Service, Vehicle } from './schemas.js';

const uninsuredBooking = `l.status='booked' AND l.starts_at >= $1
  AND (l.starts_at AT TIME ZONE 'Asia/Kolkata')::date > v.insurance_expires_on`;

export async function listVehicles(vehicleId?: number, db: Pick<PoolClient, 'query'> = pool) {
  const { rows } = await db.query(
    `SELECT v.id,v.label,v.plate,v.vehicle_type AS "vehicleType",
            CASE WHEN NOT v.is_active THEN 'inactive' ELSE COALESCE((
              SELECT u.kind FROM vehicle_unavailability u
               WHERE u.vehicle_id=v.id AND u.starts_at <= $1 AND (u.ends_at IS NULL OR u.ends_at > $1)
               ORDER BY u.kind LIMIT 1
            ), 'available') END AS status,
            v.next_service_due_on AS "nextServiceDueOn", v.is_active AS "isActive",
            v.insurance_expires_on AS "insuranceExpiresOn",
            (SELECT count(*)::int FROM lessons l WHERE l.vehicle_id=v.id AND ${uninsuredBooking}) AS "lessonsAfterInsurance",
            (SELECT min(p.expires_on) FROM vehicle_papers p WHERE p.vehicle_id=v.id) AS "nearestPaperExpiry"
       FROM vehicles v WHERE ($2::int IS NULL OR v.id=$2) ORDER BY v.id`,
    [clock.now(), vehicleId],
  );
  return rows;
}

function vehicleError(error: unknown): never {
  if (error && typeof error === 'object' && 'constraint' in error) {
    if (error.constraint === 'vehicles_plate_key') throw conflict('PLATE_IN_USE', 'That registration is already on file.');
    if (error.constraint === 'vehicles_label_key') throw conflict('LABEL_IN_USE', 'Another vehicle has this label.');
  }
  throw error;
}

export function createVehicle(data: Vehicle) {
  return withTransaction(async client => {
    const { rows: [row] } = await client.query(
      `INSERT INTO vehicles(label,plate,vehicle_type,next_service_due_on,insurance_expires_on,is_active)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
      [data.label, data.plate, data.vehicleType, data.nextServiceDueOn, data.insuranceExpiresOn, data.isActive ?? true]);
    return (await listVehicles(row.id, client))[0];
  }).catch(vehicleError);
}

export function updateVehicle(id: number, data: Partial<Vehicle>) {
  return withTransaction(async client => {
    const { rows: [current] } = await client.query(
      'SELECT vehicle_type, is_active FROM vehicles WHERE id=$1 FOR UPDATE', [id]);
    if (!current) throw notFound();
    if ((data.isActive === false && current.is_active) || (data.vehicleType && data.vehicleType !== current.vehicle_type)) {
      const booked = await client.query(
        `SELECT FROM lessons WHERE vehicle_id=$1 AND status='booked' AND ends_at > $2
         UNION ALL SELECT FROM driving_tests WHERE vehicle_id=$1 AND outcome='scheduled' AND ends_at > $2 LIMIT 1`,
        [id, clock.now()]);
      if (booked.rowCount) throw conflict('VEHICLE_BOOKED', 'Move the remaining lessons or tests before changing the type or removing this vehicle from service.');
    }
    // Omitted dates stay unchanged. An explicit null clears the field.
    await client.query(
      `UPDATE vehicles SET label=coalesce($2,label),plate=coalesce($3,plate),
              vehicle_type=coalesce($4,vehicle_type), is_active=coalesce($5,is_active),
              next_service_due_on=CASE WHEN $6 THEN $7::date ELSE next_service_due_on END,
              insurance_expires_on=CASE WHEN $8 THEN $9::date ELSE insurance_expires_on END
        WHERE id=$1`,
      [id, data.label, data.plate, data.vehicleType, data.isActive, 'nextServiceDueOn' in data, data.nextServiceDueOn,
        'insuranceExpiresOn' in data, data.insuranceExpiresOn]);
    return (await listVehicles(id, client))[0];
  }).catch(vehicleError);
}

function period<T extends { startsAt: Date; endsAt: Date | null }>(row: T) {
  return { ...row, startsAt: puneTimestamp(row.startsAt), endsAt: row.endsAt && puneTimestamp(row.endsAt) };
}

// A breakdown alert key identifies the affected booking. Re-read its live
// assignment rather than retaining a second timetable or parsing notice text.
async function movedDuringBreakdown(vehicleId: number) {
  const { rows } = await pool.query(
    `WITH moved AS (
       SELECT id AS "lessonId", NULL::int AS "drivingTestId", learner_id, vehicle_id, starts_at, 'lesson:' || id AS ref
         FROM lessons WHERE status='booked'
       UNION ALL
       SELECT NULL::int,id,learner_id,vehicle_id,starts_at,'test:' || id
         FROM driving_tests WHERE outcome='scheduled'
     )
     SELECT m."lessonId",m."drivingTestId",m.starts_at AS "startsAt",s.full_name AS "learnerName",s.phone AS "learnerPhone",
            original.label AS "from",replacement.label AS "to"
       FROM vehicle_unavailability u
       JOIN vehicles original ON original.id=u.vehicle_id
       JOIN moved m ON m.vehicle_id<>u.vehicle_id
       JOIN vehicles replacement ON replacement.id=m.vehicle_id
       JOIN learners s ON s.id=m.learner_id
      WHERE u.vehicle_id=$1 AND u.kind='breakdown' AND u.ends_at IS NULL
        AND EXISTS (SELECT FROM notifications n WHERE n.kind='vehicle_moved'
          AND n.dedupe_key='breakdown:' || u.id || ':' || m.ref)
      ORDER BY m.starts_at`, [vehicleId]);
  return rows.map(({ lessonId, drivingTestId, startsAt, ...row }) => ({
    ...row, ...(lessonId ? { lessonId } : { drivingTestId }), startsAt: puneTimestamp(startsAt),
  }));
}

export async function vehicleDetails(id: number) {
  const [vehicle] = await listVehicles(id);
  if (!vehicle) throw notFound();
  const [papers, services, fuel, breakdowns, fines, moved, conflicts] = await Promise.all([
    pool.query(
      `SELECT p.id,p.title,p.expires_on AS "expiresOn",p.file_id AS "fileId",f.filename
         FROM vehicle_papers p LEFT JOIN files f ON f.id=p.file_id
        WHERE p.vehicle_id=$1 ORDER BY p.expires_on,p.id`, [id]),
    pool.query(
      `SELECT id,service_date AS "serviceDate",description,cost_paise AS "costPaise"
         FROM vehicle_services WHERE vehicle_id=$1 ORDER BY service_date DESC,id DESC`, [id]),
    pool.query(
      `SELECT id,fuel_date AS "fuelDate",note,cost_paise AS "costPaise"
         FROM vehicle_fuel WHERE vehicle_id=$1 ORDER BY fuel_date DESC,id DESC`, [id]),
    pool.query(
      `SELECT id,kind,starts_at AS "startsAt",ends_at AS "endsAt",note
         FROM vehicle_unavailability WHERE vehicle_id=$1 ORDER BY starts_at DESC,id DESC`, [id]),
    listFines(id), movedDuringBreakdown(id),
    pool.query(
      `SELECT l.id, l.starts_at AS "startsAt", s.full_name AS "learnerName", s.phone AS "learnerPhone"
         FROM lessons l JOIN vehicles v ON v.id=l.vehicle_id JOIN learners s ON s.id=l.learner_id
        WHERE v.id=$2 AND ${uninsuredBooking} ORDER BY l.starts_at`, [clock.now(), id]),
  ]);
  const sum = (rows: { costPaise: number }[]) => rows.reduce((total, row) => total + row.costPaise, 0);
  const servicePaise = sum(services.rows);
  const fuelPaise = sum(fuel.rows);
  return {
    ...vehicle, papers: papers.rows, services: services.rows, fuel: fuel.rows,
    breakdowns: breakdowns.rows.map(period), fines, moved,
    insuranceConflicts: conflicts.rows.map(row => ({ ...row, startsAt: puneTimestamp(row.startsAt) })),
    totals: { servicePaise, fuelPaise, totalPaise: servicePaise + fuelPaise },
  };
}

export async function addPaper(vehicleId: number, data: Paper) {
  const { rows: [paper] } = await pool.query(
    `INSERT INTO vehicle_papers(vehicle_id,title,expires_on,created_at)
     SELECT id,$2,$3,$4 FROM vehicles WHERE id=$1
     RETURNING id,title,expires_on AS "expiresOn",file_id AS "fileId"`,
    [vehicleId, data.title, data.expiresOn, clock.now()],
  );
  if (!paper) throw notFound();
  return paper;
}

const signatures = new Map([
  ['application/pdf', Buffer.from('%PDF-')],
  ['image/png', Buffer.from('89504e470d0a1a0a', 'hex')],
  ['image/jpeg', Buffer.from('ffd8ff', 'hex')],
]);

export async function uploadPaper(id: number, filename: string, type: string | undefined, content: unknown, userId: number) {
  const signature = signatures.get(type ?? '');
  if (!signature || !Buffer.isBuffer(content) || !content.subarray(0, signature.length).equals(signature)) {
    throw new HttpError(400, 'FILE_TYPE', 'Choose a JPEG, PNG or PDF matching its file type.');
  }
  return withTransaction(async (client: PoolClient) => {
    const { rows: [paper] } = await client.query('SELECT vehicle_id,file_id FROM vehicle_papers WHERE id=$1 FOR UPDATE', [id]);
    if (!paper) throw notFound();
    const values = [paper.vehicle_id, filename, type, content.length, content, userId, clock.now()];
    const { rows: [file] } = paper.file_id
      ? await client.query(
        `UPDATE files SET filename=$2,mime_type=$3,size_bytes=$4,content=$5,uploaded_by=$6,uploaded_at=$7
          WHERE vehicle_id=$1 AND id=$8 AND kind='vehicle_paper' RETURNING id`, [...values, paper.file_id])
      : await client.query(
        `INSERT INTO files(vehicle_id,kind,filename,mime_type,size_bytes,content,uploaded_by,uploaded_at)
         VALUES ($1,'vehicle_paper',$2,$3,$4,$5,$6,$7) RETURNING id`, values);
    if (!file) throw notFound();
    if (!paper.file_id) await client.query('UPDATE vehicle_papers SET file_id=$2 WHERE id=$1', [id, file.id]);
    return { id: file.id, kind: 'vehicle_paper', filename, sizeBytes: content.length };
  });
}

export async function addService(vehicleId: number, input: Service, userId: number) {
  return withTransaction(async (client: PoolClient) => {
    if (input.nextServiceDueOn) {
      await client.query('UPDATE vehicles SET next_service_due_on=$2 WHERE id=$1', [vehicleId, input.nextServiceDueOn]);
    }
    const { rows: [service] } = await client.query(
      `INSERT INTO vehicle_services(vehicle_id,service_date,description,cost_paise,created_by,created_at)
       SELECT id,$2,$3,$4,$5,$6 FROM vehicles WHERE id=$1
       RETURNING id,service_date AS "serviceDate",description,cost_paise AS "costPaise"`,
      [vehicleId, input.serviceDate, input.description, input.costPaise, userId, clock.now()],
    );
    if (!service) throw notFound();
    return service;
  });
}

export async function addFuel(vehicleId: number, input: Fuel, userId: number) {
  const { rows: [fuel] } = await pool.query(
    `INSERT INTO vehicle_fuel(vehicle_id,fuel_date,cost_paise,note,created_by,created_at)
     SELECT id,$2,$3,$4,$5,$6 FROM vehicles WHERE id=$1
     RETURNING id,fuel_date AS "fuelDate",cost_paise AS "costPaise",note`,
    [vehicleId, input.fuelDate, input.costPaise, input.note ?? '', userId, clock.now()],
  );
  if (!fuel) throw notFound();
  return fuel;
}

export async function listFines(vehicleId?: number, id?: number, db: Pick<PoolClient, 'query'> = pool) {
  const { rows } = await db.query(
    `SELECT f.id,f.vehicle_id AS "vehicleId",f.offence_at AS "offenceAt",f.description,f.amount_paise AS "amountPaise",
            f.lesson_id AS "lessonId",f.driving_test_id AS "drivingTestId",f.instructor_id AS "instructorId",
            f.learner_id AS "learnerId",u.full_name AS "instructorName",l.full_name AS "learnerName",f.traced_by AS "tracedBy",f.trace_basis AS "traceBasis"
       FROM fines f LEFT JOIN instructors i ON i.id=f.instructor_id LEFT JOIN users u ON u.id=i.user_id
       LEFT JOIN learners l ON l.id=f.learner_id
      WHERE ($1::int IS NULL OR f.vehicle_id=$1) AND ($2::int IS NULL OR f.id=$2)
      ORDER BY f.offence_at DESC,f.id DESC`, [vehicleId, id],
  );
  return rows.map(row => ({ ...row, offenceAt: puneTimestamp(row.offenceAt) }));
}

export async function recordFine(input: Fine, userId: number) {
  return withTransaction(async (client: PoolClient) => {
    const params = [input.vehicleId, input.offenceAt];
    const lessons = await client.query<Lesson>(
      `SELECT l.id AS "lessonId",l.instructor_id AS "instructorId",l.learner_id AS "learnerId",
              l.starts_at AS "startsAt",l.ends_at AS "endsAt",u.full_name AS "instructorName",s.full_name AS "learnerName"
         FROM lessons l JOIN instructors i ON i.id=l.instructor_id JOIN users u ON u.id=i.user_id
         JOIN learners s ON s.id=l.learner_id
        WHERE l.vehicle_id=$1 AND l.status IN ('booked','completed')
          AND (l.starts_at AT TIME ZONE 'Asia/Kolkata')::date=($2::timestamptz AT TIME ZONE 'Asia/Kolkata')::date
        ORDER BY l.id FOR SHARE OF l`, params,
    );
    // An early outcome releases the car even though the planned end stays on the test.
    const tests = await client.query<TestDrive>(
      `SELECT id AS "drivingTestId",learner_id AS "learnerId",starts_at AS "startsAt",
              least(ends_at, outcome_recorded_at) AS "endsAt"
         FROM driving_tests WHERE vehicle_id=$1 AND starts_at <= $2
          AND $2 < least(ends_at, outcome_recorded_at) FOR SHARE`, params,
    );
    const trace = traceFine(input.offenceAt, lessons.rows, tests.rows);
    const basis = trace.basis ?? null;
    const { rows: [saved] } = await client.query(
      `INSERT INTO fines(vehicle_id,offence_at,description,amount_paise,lesson_id,driving_test_id,
                         instructor_id,learner_id,traced_by,created_by,created_at,trace_basis)
       SELECT id,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12 FROM vehicles WHERE id=$1 RETURNING id`,
      [...params, input.description, input.amountPaise, trace.lessonId, trace.drivingTestId,
        trace.instructorId, trace.learnerId, basis ? 'system' : 'none', userId, clock.now(), basis],
    );
    if (!saved) throw notFound();
    const [fine] = await listFines(undefined, saved.id, client);
    return { fine, trace: { ...trace, before: trace.before && period(trace.before), after: trace.after && period(trace.after) } };
  });
}

export async function assignFine(id: number, data: Assignment) {
  return withTransaction(async (client: PoolClient) => {
    try {
      const result = await client.query(
        `UPDATE fines SET instructor_id=COALESCE($2,instructor_id),learner_id=COALESCE($3,learner_id),
             traced_by='staff',trace_basis='manual' WHERE id=$1`,
        [id, data.instructorId, data.learnerId],
      );
      if (!result.rowCount) throw notFound();
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === '23503') {
        throw new HttpError(400, 'INVALID_ASSIGNEE', 'Choose an existing instructor or learner.');
      }
      throw error;
    }
    const [fine] = await listFines(undefined, id, client);
    return fine;
  });
}
