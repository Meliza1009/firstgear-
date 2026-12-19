import { readFile } from 'node:fs/promises';
import type { PoolClient } from 'pg';
import { addDays, instantFromIst } from '../../lib/time.js';
import { replaceTestReservations } from '../../modules/scheduling/reservations.js';
import type { School } from './scenes12.js';

const sampleKinds = ['id_proof', 'address_proof', 'photo', 'signature'] as const;

async function documents(client: PoolClient, { students }: School) {
  // Only clearly labelled training samples are used for the seeded files.
  const samples = await Promise.all(sampleKinds.map(async kind => ({
    kind, content: await readFile(new URL(`../../../../database/demo-files/${kind}.png`, import.meta.url)),
  })));
  for (const [index, person] of students.entries()) {
    for (const { kind, content } of samples) {
      // Leave the main learner's form unsigned for the live signing flow.
      if (index === 0 && kind !== 'id_proof') continue;
      const { rows: [file] } = await client.query<{ id: number }>(`
        INSERT INTO files (learner_id, kind, filename, mime_type, size_bytes, content, uploaded_by, uploaded_at)
        VALUES ($1, $2, $3, 'image/png', $4, $5, $6, $7) RETURNING id
      `, [person.learnerId, kind, `sample-${kind}.png`, content.length, content,
        person.userId, person.enrolledAt]);
      if (kind === 'signature') {
        await client.query('UPDATE enrolments SET signature_file_id=$1, signed_at=$2 WHERE id=$3',
          [file.id, person.enrolledAt, person.enrolmentId]);
      }
    }
  }
}

export async function seedLicences(client: PoolClient, school: School, now: Date) {
  const { students, today, officeId, vehicleByLabel } = school;
  const day = (offset: number) => addDays(today, offset);
  await documents(client, school);
  const licences = new Map<number, number>();

  for (const [number, age] of [[9, 59], [10, 172], [11, 29], [12, 62], [13, 30], [16, 75], [17, 75]]) {
    const learner = students[number - 1];
    const { rows: [licence] } = await client.query<{ id: number }>(`
      INSERT INTO learner_licences (learner_id, vehicle_type, licence_number, issued_on, created_by, created_at)
      VALUES ($1, 'car', $2, $3, $4, $5) RETURNING id
    `, [learner.learnerId, `DEMO-LL-${number}`, day(-age), officeId, learner.enrolledAt]);
    licences.set(number, licence.id);
    await client.query('UPDATE enquiries SET has_learner_licence=true WHERE learner_id=$1', [learner.learnerId]);
  }

  async function test(number: number, offset: number, outcome: 'scheduled' | 'failed' | 'passed',
    vehicle?: string, attempt = 1) {
    const student = students[number - 1];
    const vehicleId = vehicle ? vehicleByLabel.get(vehicle)! : null;
    const startsAt = instantFromIst(day(offset), 840);
    const endsAt = instantFromIst(day(offset), 960);
    const { rows: [exam] } = await client.query<{ id: number }>(`
      INSERT INTO driving_tests (learner_id, enrolment_id, licence_id, starts_at, ends_at, vehicle_id,
                                 attempt_no, outcome, outcome_recorded_at, created_by, created_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id
    `, [student.learnerId, student.enrolmentId, licences.get(number), startsAt, endsAt, vehicleId, attempt,
      outcome, outcome === 'scheduled' ? null : endsAt, officeId, offset > 0 ? now : instantFromIst(day(offset - 1), 840)]);
    await replaceTestReservations(client, { testId: exam.id, learnerId: student.learnerId, vehicleId, startsAt, endsAt });
    if (outcome === 'passed') {
      await client.query("UPDATE enrolments SET status='completed' WHERE id=$1", [student.enrolmentId]);
      await client.query(`
        INSERT INTO notifications(user_id,kind,title,body,link,created_at)
        VALUES ($1,'test_passed','You passed your driving test','Tell the school about your lessons.',$2,$3)
      `, [student.userId, `/learner/review?enrolmentId=${student.enrolmentId}`, endsAt]);
    }
  }

  // Friday must be strictly in the past, even if the database is seeded on Friday.
  const weekday = instantFromIst(today, 720).getUTCDay();
  await test(9, -((weekday + 2) % 7 || 7), 'scheduled');
  await test(12, -2, 'failed');
  await test(13, 1, 'scheduled', 'Car 4');
  await test(16, -14, 'failed', 'Car 8');
  await test(16, -5, 'passed', 'Car 8', 2);
  await test(17, -6, 'passed', 'Car 9');
  await client.query(`
    INSERT INTO reviews (learner_id, enrolment_id, rating, comment, created_at)
    VALUES ($1,$2,5,'The extra parking practice helped on test day.',$3)
  `, [students[16].learnerId, students[16].enrolmentId, instantFromIst(day(-5), 720)]);
}
