import type { PoolClient } from 'pg';
import { addDays, instantFromIst } from '../../lib/time.js';
import { addLesson, type School } from './scenes12.js';

export async function seedTraining(client: PoolClient, school: School) {
  const { students, instructorIds, officeId, today, vehicleByLabel, gapMinutes } = school;
  const day = (offset: number) => addDays(today, offset);

  async function practice(number: number, instructor: number, vehicle: number, date: string,
    startMinutes: number, ratings: number[], note = '') {
    const person = students[number - 1];
    const lesson = await addLesson(client, officeId, person.enrolledAt, gapMinutes, {
      learnerId: person.learnerId, enrolmentId: person.enrolmentId,
      instructorId: instructorIds[instructor - 1],
      vehicleId: vehicleByLabel.get(`${person.vehicleType === 'car' ? 'Car' : 'Scooter'} ${vehicle}`)!,
      date, startMinutes, durationMinutes: person.duration, completed: true,
      pickup: !!person.pickupAddress, pickupAddress: person.pickupAddress,
    });
    await client.query(`
      INSERT INTO lesson_skill_ratings (lesson_id, skill_id, rating)
      SELECT $1, id, ($2::smallint[])[sort_order] FROM skills WHERE vehicle_type=$3
    `, [lesson, ratings, person.vehicleType]);
    if (note) await client.query('UPDATE lessons SET instructor_note=$1 WHERE id=$2', [note, lesson]);
  }

  // A substitute can see eleven ratings and where to resume the course.
  for (let n = 1; n <= 11; n++) {
    const note = n === 11 ? 'Steering is steady. Practise lining up the rear wheel and holding the biting point on a hill.'
      : n === 7 ? 'Checks both mirrors before turning. Still needs a prompt before reversing.'
      : n === 2 ? 'Work on keeping both hands relaxed on the wheel.' : '';
    await practice(1, 1, 1, day(n - 12), 465, [n < 3 ? 1 : n < 7 ? 2 : 3, 1, 1], note);
  }

  // Twenty counted lessons and a new extra lesson after an unsuccessful test.
  for (let n = 1; n <= 20; n++) {
    await practice(12, 7, 6, day(n - 24), 915, [3, n < 10 ? 1 : 2, 2]);
    for (const number of [16, 17]) {
      await practice(number, number - 8, number - 8, day(n - 50), 990,
        [3, n < 12 ? 2 : 3, n < 14 ? 2 : 3]);
    }
  }
  await client.query('UPDATE enrolments SET extra_lessons=1 WHERE id=$1', [students[11].enrolmentId]);

  // Two fine traces and two learners who favour the same school car on test day.
  await practice(3, 3, 3, day(-1), 570, [2, 1, 2], 'Stay behind the stop line at junctions.');
  await practice(4, 4, 3, day(-1), 690, [3, 2, 2], 'Allow more room before starting the turn.');
  for (const offset of [-4, -2, -1]) {
    await practice(11, 2, 4, day(offset), 495, [3, 2, 3]);
    await practice(13, 5, 4, day(offset), 600, [3, 3, 2]);
  }
  await practice(15, 8, 2, day(-2), 850, [2, 2, 1], 'Practise tighter turns at walking pace.');

  const late = students[5];
  await client.query(`
    INSERT INTO lessons (learner_id, enrolment_id, kind, instructor_id, vehicle_id, starts_at, ends_at,
                         status, cancelled_at, cancelled_by, created_by, created_at)
    VALUES ($1,$2,'course',$3,$4,$5,$6,'cancelled_late',$7,'learner',$8,$9)
  `, [late.learnerId, late.enrolmentId, instructorIds[2], vehicleByLabel.get('Car 2'),
    instantFromIst(day(-2), 660), instantFromIst(day(-2), 705),
    instantFromIst(day(-2), 610), late.userId, late.enrolledAt]);

  for (const [number, kind, days] of [
    [1, 'simulator', 18], [1, 'simulator', 16], [1, 'theory', 14], [1, 'road_signs', 13],
    [11, 'theory', 10], [13, 'road_signs', 9], [14, 'theory', 2],
  ] as const) {
    await client.query(`
      INSERT INTO course_sessions (enrolment_id, kind, attended_on, recorded_by, created_at)
      VALUES ($1, $2, $3, $4, $5)
    `, [students[number - 1].enrolmentId, kind, day(-days), officeId, instantFromIst(day(-days), 840)]);
  }

  const { rows: questions } = await client.query<{ id: number; correct_option: number; option_count: number }>(
    'SELECT id, correct_option, jsonb_array_length(options) AS option_count FROM quiz_questions ORDER BY id');
  // Exercise the threshold, a score below it, improvement, and no attempt yet.
  for (const [i, number] of [1, 2, 3, 4, 5, 6, 7, 8, 14, 15].entries()) {
    const student = students[number - 1];
    const scores = [[5, 8], [9], [5], [7], [], [10], [4, 6], [6, 9], [], [7]][i];
    await client.query('UPDATE enrolments SET ll_test_on=$1 WHERE id=$2',
      [day(1 + i % 6), student.enrolmentId]);
    for (const [attempt, score] of scores.entries()) {
      const answers = Array.from({ length: 10 }, (_, j) => {
        const question = questions[(i + 7 * j + attempt) % questions.length];
        return { questionId: question.id, option: (question.correct_option + (j < score ? 0 : 1)) % question.option_count };
      });
      await client.query(`
        INSERT INTO quiz_attempts (learner_id, total, score, answers, submitted_at)
        VALUES ($1, 10, $2, $3::jsonb, $4)
      `, [student.learnerId, score, JSON.stringify(answers), instantFromIst(day(-3 + attempt), 1080)]);
    }
  }
}
