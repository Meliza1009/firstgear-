import type { PoolClient } from 'pg';
import { addLesson, type School } from './scenes12.js';
import { addDays, instantFromIst, istDate } from '../../lib/time.js';
import { traceFine, type Lesson } from '../../modules/fleet/fines.js';

const repairs = [
  { label: 'Car 10', daysAgo: 17, kind: 'breakdown', description: 'Replace starter motor', costPaise: 480000 },
  { label: 'Scooter 5', daysAgo: 12, kind: 'breakdown', description: 'Repair rear puncture', costPaise: 28000 },
  { label: 'Car 11', daysAgo: 8, kind: 'garage', description: 'Oil change and brake inspection', costPaise: 265000 },
  { label: 'Car 10', daysAgo: 5, kind: 'breakdown', description: 'Replace battery and inspect alternator', costPaise: 395000 },
  { label: 'Scooter 6', daysAgo: 2, kind: 'garage', description: 'Service brakes and replace oil', costPaise: 95000 },
] as const;

// Each pair represents the earlier and most recent fuel receipt for that vehicle, in paise.
const fuelReceipts = {
  car: [
    [180000, 150000], [135000, 160000], [175000, 140000], [160000, 190000],
    [120000, 140000], [115000, 130000], [150000, 160000], [135000, 155000],
    [145000, 165000], [90000, 110000], [110000, 150000], [140000, 130000],
  ],
  scooter: [
    [35000, 30000], [25000, 36000], [30000, 32000], [27000, 31000],
    [24000, 30000], [32000, 33000],
  ],
};

async function seedFines(client: PoolClient, yesterday: string, officeId: number, carId: number, now: Date) {
  const at = (minutes: number) => instantFromIst(yesterday, minutes);
  const { rows } = await client.query<Lesson>(`
    SELECT l.id AS "lessonId", l.learner_id AS "learnerId", l.instructor_id AS "instructorId",
           l.starts_at AS "startsAt", l.ends_at AS "endsAt", s.full_name AS "learnerName",
           u.full_name AS "instructorName"
      FROM lessons l JOIN learners s ON s.id = l.learner_id
      JOIN instructors i ON i.id = l.instructor_id JOIN users u ON u.id = i.user_id
     WHERE l.vehicle_id = $1 AND l.starts_at >= $2 AND l.starts_at < $3 AND l.status = 'completed'
  `, [carId, at(0), at(1440)]);
  for (const [minute, basis, description, amount] of [
    [595, 'lesson', 'Red light at University Circle', 100000],
    [660, 'between_lessons', 'Parking in a restricted bay', 50000],
  ] as const) {
    const trace = traceFine(at(minute), rows, []);
    if (trace.basis !== basis) throw new Error(`Missing Car 3 fine fixture for ${basis}.`);
    await client.query(`
      INSERT INTO fines (vehicle_id, offence_at, description, amount_paise, lesson_id,
                         instructor_id, learner_id, traced_by, trace_basis, created_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,'system',$8,$9,$10)
    `, [carId, at(minute), description, amount, trace.lessonId, trace.instructorId,
      trace.learnerId, trace.basis, officeId, now]);
  }
}

export async function seedFleet(client: PoolClient, now: Date, school: School): Promise<void> {
  const { officeId, students, instructorIds, gapMinutes } = school;
  const today = istDate(now);
  const day = (offset: number) => addDays(today, offset);
  const { rows: vehicles } = await client.query<{ id: number; label: string; vehicle_type: 'car' | 'scooter' }>(
    'SELECT id, label, vehicle_type FROM vehicles ORDER BY id',
  );
  const byLabel = new Map(vehicles.map(v => [v.label, v.id]));
  const insuranceDays: Record<string, number> = { 'Scooter 3': 7, 'Scooter 6': 6, 'Car 12': 12 };
  for (const [index, vehicle] of vehicles.entries()) {
    const { id, label, vehicle_type: type } = vehicle;
    const number = Number(label.split(' ')[1]);
    const insurance = day(insuranceDays[label] ?? 36 + (index * 47) % 290);
    const service = day(label === 'Car 2' || label === 'Car 10' ? 3 : 15 + (index * 13) % 72);
    await client.query('UPDATE vehicles SET insurance_expires_on=$1, next_service_due_on=$2 WHERE id=$3',
      [insurance, service, id]);
    await client.query(`
      INSERT INTO vehicle_papers (vehicle_id, title, expires_on, created_at)
      VALUES ($1,'Insurance',$2,$5), ($1,'Pollution certificate',$3,$5), ($1,'Registration',$4,$5)
    `, [id, insurance, day(21 + (index * 23) % 145), day(365 + index * 39), instantFromIst(day(-20), 600)]);

    const [earlier, latest] = fuelReceipts[type][number - 1];
    const firstDate = day(-19 + index % 5);
    const lastDate = label === 'Car 7' ? today : day(-1 - index % 7);
    await client.query(`
      INSERT INTO vehicle_fuel (vehicle_id, fuel_date, cost_paise, note, created_by, created_at)
      VALUES ($1,$2,$3,'Kothrud fuel station',$4,$5), ($1,$6,$7,'Baner fuel station',$4,$8)
    `, [id, firstDate, earlier, officeId, instantFromIst(firstDate, 960),
      lastDate, latest, lastDate === today ? now : instantFromIst(lastDate, 960)]);
  }

  for (const repair of repairs) {
    const id = byLabel.get(repair.label);
    const date = day(-repair.daysAgo);
    const start = instantFromIst(date, 540);
    const end = instantFromIst(date, 780);
    await client.query(`
      INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at, ends_at, note, reported_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$3)
    `, [id, repair.kind, start, end, repair.description, officeId]);
    await client.query(`
      INSERT INTO vehicle_services (vehicle_id, service_date, description, cost_paise, created_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6)
    `, [id, date, repair.description, repair.costPaise, officeId, end]);
  }
  await seedFines(client, day(-1), officeId, byLabel.get('Car 3')!, now);

  // A completed Car 7 drive gives the fine tracer a past lesson and a later gap.
  const car7 = byLabel.get('Car 7')!;
  const fineDate = addDays(today, -3);
  const fineLesson = await addLesson(client, officeId, instantFromIst(fineDate, 8 * 60), gapMinutes, {
    learnerId: students[9].learnerId, enrolmentId: students[9].enrolmentId,
    instructorId: instructorIds[2], vehicleId: car7, date: fineDate,
    startMinutes: 9 * 60, durationMinutes: 45, completed: true,
  });
  await client.query(`
    INSERT INTO fines (vehicle_id, offence_at, description, amount_paise, lesson_id,
      instructor_id, learner_id, traced_by, trace_basis, created_by, created_at)
    VALUES ($1, $2, 'Demo red-light fine during lesson', 100000, $3, $4, $5,
      'system', 'lesson', $6, $7)
  `, [car7, instantFromIst(fineDate, 9 * 60 + 15), fineLesson, instructorIds[2],
    students[9].learnerId, officeId, now]);
  await client.query(`
    INSERT INTO fines (vehicle_id, offence_at, description, amount_paise, created_by, created_at)
    VALUES ($1, $2, 'Demo red-light fine between lessons', 100000, $3, $4)
  `, [car7, instantFromIst(fineDate, 10 * 60), officeId, now]);

  await client.query(`
    INSERT INTO vehicle_services (vehicle_id, service_date, description, cost_paise, created_by, created_at)
    VALUES ($1, $2, 'Demo brake service', 120000, $3, $4),
           ($5, $2, 'Demo scheduled maintenance', 65000, $3, $4)
  `, [car7, addDays(today, -2), officeId, now, byLabel.get('Car 10')]);
  await client.query(`
    INSERT INTO vehicle_fuel (vehicle_id, fuel_date, cost_paise, note, created_by, created_at)
    VALUES ($1, $2, 35000, 'Demo fuel', $3, $4),
           ($5, $2, 18000, 'Demo fuel', $3, $4)
  `, [car7, addDays(today, -1), officeId, now, byLabel.get('Car 10')]);
  await client.query(`
    INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at, ends_at, note, reported_by, created_at)
    VALUES ($1, 'breakdown', $2, $3, 'Demo resolved breakdown', $4, $5)
  `, [byLabel.get('Car 9'), instantFromIst(addDays(today, -4), 8 * 60),
    instantFromIst(addDays(today, -4), 12 * 60), officeId, now]);

  // Match the reminder worker's keys, so startup never duplicates the initial notices.
  await client.query(`
    WITH due AS (
      SELECT 'paper' AS kind, p.id, p.vehicle_id, p.title, p.expires_on AS due_on
        FROM vehicle_papers p WHERE p.expires_on BETWEEN $1 AND $2
      UNION ALL
      SELECT 'service', id, id, 'Service', next_service_due_on
        FROM vehicles WHERE next_service_due_on BETWEEN $1 AND $2
    )
    INSERT INTO notifications (user_id, kind, title, body, link, dedupe_key, created_at)
    SELECT u.id, d.kind || '_reminder', v.label || ' · ' || d.title,
           d.title || CASE WHEN d.kind = 'service' THEN ' is due on ' ELSE ' expires on ' END || d.due_on || '.',
           '/office/fleet/' || v.id, d.kind || ':' || d.id || ':' || d.due_on, $3
      FROM due d JOIN vehicles v ON v.id = d.vehicle_id CROSS JOIN users u
     WHERE u.role IN ('office','owner') AND u.is_active
     ORDER BY d.due_on DESC, v.id, u.id
  `, [today, day(14), now]);
}
