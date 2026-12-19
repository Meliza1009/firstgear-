import type { PoolClient } from 'pg';
import { addDays, instantFromIst } from '../../lib/time.js';
import { addLesson, type School } from './scenes12.js';

export async function seedTimetable(client: PoolClient, school: School, now: Date) {
  const { today, bookingDate, students, officeId, instructorIds, vehicleByLabel, gapMinutes } = school;
  const tomorrow = addDays(today, 1);
  async function book(number: number, instructor: number, vehicle: number, date: string, startMinutes: number) {
    const person = students[number - 1];
    return addLesson(client, officeId, person.enrolledAt, gapMinutes, {
      learnerId: person.learnerId, enrolmentId: person.enrolmentId, instructorId: instructorIds[instructor - 1],
      vehicleId: vehicleByLabel.get(`${person.vehicleType === 'car' ? 'Car' : 'Scooter'} ${vehicle}`)!,
      date, startMinutes, durationMinutes: person.duration,
      pickup: !!person.pickupAddress, pickupAddress: person.pickupAddress,
    });
  }

  const lesson12 = await book(1, 1, 1, today, 585);
  await book(1, 1, 1, tomorrow, 600);
  await book(14, 3, 2, today, 540);
  await book(15, 9, 1, today, 900);
  await book(6, 10, 5, today, 1020);
  await book(3, 7, 7, today, 1125);
  await book(4, 8, 3, tomorrow, 975);
  const extra = await book(12, 9, 6, tomorrow, 1020);
  await client.query("UPDATE lessons SET kind='extra',created_at=$1 WHERE id=$2", [now, extra]);

  // This first pickup finishes at 07:00. The 15-minute travel hold leaves
  // exactly one free instructor for the 07:00 booking race.
  await book(5, 7, 7, bookingDate, 375);
  // Keep the follow-on Car 7 lessons on the same day as the 06:15 pick-up.
  await book(8, 5, 7, bookingDate, 495);
  await book(9, 5, 7, bookingDate, 600);
  // Six simultaneous lessons during a short inspection of the remaining fleet.
  // Car 12 is already at the garage. Losing Car 7 flags one lesson for a call.
  for (const [student, instructor, car] of [[9, 1, 3], [2, 2, 2], [3, 3, 7], [4, 4, 4], [8, 5, 5], [6, 7, 1]]) {
    await book(student, instructor, car, bookingDate, 675);
  }
  await client.query(`
    INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at, ends_at, note, reported_by, created_at)
    SELECT id,'garage',$1,$2,'Fleet inspection at the school workshop',$3,$4
      FROM vehicles WHERE label IN ('Car 6','Car 8','Car 9','Car 10','Car 11')
  `, [instantFromIst(bookingDate, 675), instantFromIst(bookingDate, 720), officeId, now]);

  await client.query(`
    INSERT INTO notifications (user_id, kind, title, body, link, created_at)
      SELECT id, 'course', 'Sign your enrolment form', 'Upload your documents and sign the form.',
             '/learner/documents', $1::timestamptz FROM users WHERE email='learner@firstgear.demo'
    UNION ALL
      SELECT id, 'progress', 'Eleven lessons completed', 'See Ananya’s latest instructor notes.',
             '/parent', $1 FROM users WHERE email='parent@firstgear.demo'
    UNION ALL
      SELECT id, 'lesson', 'Pick-up in Kothrud', 'Review Ananya’s notes before lesson 12.',
             $2, $1 FROM users WHERE email='instructor1@firstgear.demo'
    UNION ALL
      SELECT id, 'follow_up', 'A follow-up is overdue', 'Call Kabir Singh about his car lessons.',
             '/office/enquiries', $1 FROM users WHERE role IN ('owner','office')
  `, [now, `/instructor/lessons/${lesson12}`]);
}
