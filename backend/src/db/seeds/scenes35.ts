import type { PoolClient } from 'pg';
import { addDays, instantFromIst, istDate } from '../../lib/time.js';
import { addLesson } from './scenes12.js';

type Question = {
  topic: 'road_signs' | 'traffic_rules';
  question: string;
  options: [string, string, string, string];
  correct: number;
};

// Demo samples, based on the Delhi Traffic Police road-sign guide.
const questions: Question[] = [
  { topic: 'road_signs', question: 'What does a STOP sign require?', options: ['Slow down only', 'Stop before proceeding', 'Sound the horn', 'Turn left'], correct: 1 },
  { topic: 'road_signs', question: 'What does a NO ENTRY sign mean?', options: ['Parking is allowed', 'Road ends soon', 'Do not enter from this side', 'Use the left lane'], correct: 2 },
  { topic: 'road_signs', question: 'What does GIVE WAY ask a driver to do?', options: ['Yield to other traffic', 'Accelerate', 'Park here', 'Make a U-turn'], correct: 0 },
  { topic: 'road_signs', question: 'What does a ONE WAY sign indicate?', options: ['Two-way traffic', 'No vehicles', 'Pedestrian path', 'Traffic moves in one direction'], correct: 3 },
  { topic: 'road_signs', question: 'What does a SPEED LIMIT sign show?', options: ['Recommended gear', 'Maximum permitted speed', 'Distance to town', 'Parking time'], correct: 1 },
  { topic: 'road_signs', question: 'What does a NO U-TURN sign prohibit?', options: ['Turning back on that road', 'Driving straight', 'Stopping at a signal', 'Changing gear'], correct: 0 },
  { topic: 'road_signs', question: 'What does a NO HORN sign prohibit?', options: ['Turning right', 'Parking', 'Using the horn', 'Overtaking'], correct: 2 },
  { topic: 'road_signs', question: 'What does a NO PARKING sign prohibit?', options: ['Passing through', 'Parking a vehicle', 'Turning left', 'Walking'], correct: 1 },
  { topic: 'road_signs', question: 'What does a PEDESTRIAN CROSSING warning indicate?', options: ['Fuel station', 'Railway station', 'Parking lot', 'People may cross ahead'], correct: 3 },
  { topic: 'road_signs', question: 'What does a SCHOOL AHEAD warning suggest?', options: ['Drive with extra care', 'Increase speed', 'Park on the crossing', 'Ignore pedestrians'], correct: 0 },
  { topic: 'road_signs', question: 'What does a NARROW ROAD AHEAD sign warn of?', options: ['Road widening', 'Narrower road ahead', 'One-way traffic', 'No entry'], correct: 1 },
  { topic: 'road_signs', question: 'What does a NARROW BRIDGE sign warn of?', options: ['Bridge with limited width', 'Parking on bridge', 'Bridge closed', 'No pedestrians'], correct: 0 },
  { topic: 'road_signs', question: 'What does a RIGHT HAND CURVE warning show?', options: ['Left turn required', 'Roundabout', 'Bend to the right', 'No right turn'], correct: 2 },
  { topic: 'road_signs', question: 'What does a LEFT HAND CURVE warning show?', options: ['No left turn', 'Bend to the left', 'One-way road', 'Parking area'], correct: 1 },
  { topic: 'road_signs', question: 'What does a CROSS ROAD warning show?', options: ['Road closed', 'Road narrows', 'Rail crossing', 'Intersection ahead'], correct: 3 },
  { topic: 'road_signs', question: 'What does a ROUNDABOUT warning indicate?', options: ['Roundabout ahead', 'No turning', 'Fuel station', 'One-way bridge'], correct: 0 },
  { topic: 'road_signs', question: 'What does a SLIPPERY ROAD warning suggest?', options: ['More grip ahead', 'Avoid sudden movements', 'Speed up', 'Park immediately'], correct: 1 },
  { topic: 'road_signs', question: 'What does a ROAD WORKS warning mean?', options: ['Parking available', 'School nearby', 'Work on the road ahead', 'No pedestrians'], correct: 2 },
  { topic: 'road_signs', question: 'What does a GUARDED RAILWAY CROSSING warning indicate?', options: ['Rail crossing with a gate ahead', 'Bus stop', 'Bridge ahead', 'No entry'], correct: 0 },
  { topic: 'road_signs', question: 'What does a HOSPITAL information sign point to?', options: ['Police station', 'Service centre', 'School', 'Hospital'], correct: 3 },
  { topic: 'traffic_rules', question: 'Where should a driver stop at a red light with a stop line?', options: ['After the crossing', 'Before the stop line', 'In the junction', 'On the crossing'], correct: 1 },
  { topic: 'traffic_rules', question: 'What is a zebra crossing for?', options: ['Vehicle parking', 'U-turns', 'Pedestrians crossing', 'Overtaking'], correct: 2 },
  { topic: 'traffic_rules', question: 'What should a driver do when pedestrians are using a zebra crossing?', options: ['Give way', 'Sound the horn', 'Speed up', 'Overtake'], correct: 0 },
  { topic: 'traffic_rules', question: 'What do double continuous centre lines indicate?', options: ['Overtake freely', 'Parking zone', 'Bus lane', 'Do not cross the lines'], correct: 3 },
  { topic: 'traffic_rules', question: 'When should a driver enter a yellow box junction?', options: ['When space is clear beyond it', 'To wait for a turn', 'To park briefly', 'Whenever traffic stops'], correct: 0 },
  { topic: 'traffic_rules', question: 'What should a driver do at a GIVE WAY marking?', options: ['Speed up', 'Yield to traffic with priority', 'Park', 'Make a U-turn'], correct: 1 },
  { topic: 'traffic_rules', question: 'What do broken lane lines mark?', options: ['Footpaths', 'Rail tracks', 'Traffic lanes', 'Parking fees'], correct: 2 },
  { topic: 'traffic_rules', question: 'How should a driver approach a warning sign for a sharp bend?', options: ['Accelerate', 'Stop in the lane', 'Ignore it', 'Slow and watch the road'], correct: 3 },
  { topic: 'traffic_rules', question: 'What is the safest action before changing lanes?', options: ['Check mirrors and the blind spot', 'Close your eyes', 'Brake suddenly', 'Sound the horn only'], correct: 0 },
  { topic: 'traffic_rules', question: 'How should a driver approach a school crossing?', options: ['Drive faster', 'Be ready to yield to children', 'Park on the crossing', 'Overtake at the crossing'], correct: 1 },
];

type LearnerRow = { id: number; enrolmentId: number; number: number };

export async function seedScenes35(client: PoolClient, now: Date): Promise<void> {
  const today = istDate(now);
  const { rows: [office] } = await client.query<{ id: number }>(
    "SELECT id FROM users WHERE email = 'office@firstgear.demo'",
  );
  const { rows: learners } = await client.query<LearnerRow>(`
    SELECT l.id, e.id AS "enrolmentId",
           CASE WHEN u.email = 'learner@firstgear.demo' THEN 1
                ELSE substring(u.email FROM '^learner([0-9]+)@')::integer END AS number
    FROM learners l JOIN users u ON u.id = l.user_id
    JOIN enrolments e ON e.learner_id = l.id
    WHERE u.email = 'learner@firstgear.demo'
       OR u.email ~ '^learner[0-9]+@firstgear[.]demo$'
    ORDER BY number
  `);
  const { rows: instructors } = await client.query<{ id: number }>(
    'SELECT id FROM instructors ORDER BY id',
  );
  const { rows: vehicles } = await client.query<{ id: number; label: string }>(
    'SELECT id, label FROM vehicles',
  );
  const { rows: skills } = await client.query<{ id: number; name: string }>(
    "SELECT id, name FROM skills WHERE vehicle_type = 'car'",
  );
  const { rows: [gap] } = await client.query<{ minutes: number }>(
    "SELECT value::integer AS minutes FROM settings WHERE key = 'pickup_gap_minutes'",
  );
  const learner = new Map(learners.map(row => [row.number, row]));
  const vehicle = new Map(vehicles.map(row => [row.label, row.id]));
  const skill = new Map(skills.map(row => [row.name, row.id]));
  if (!office || learners.length !== 15 || instructors.length !== 10 || vehicles.length !== 18 || !gap
    || !learner.get(1) || !vehicle.get('Car 7') || skills.length !== 3) {
    throw new Error('Scene 1 and 2 demo data is incomplete.');
  }

  // Learner 1's existing 07:00 booking is lesson 12. The parent login is linked to this learner.
  for (let index = 0; index < 11; index += 1) {
    const date = addDays(today, index - 11);
    const startsAt = instantFromIst(date, 9 * 60);
    const lessonId = await addLesson(client, office.id, startsAt, gap.minutes, {
      learnerId: learner.get(1)!.id, enrolmentId: learner.get(1)!.enrolmentId,
      instructorId: instructors[1].id, vehicleId: vehicle.get('Car 2')!,
      date, startMinutes: 9 * 60, durationMinutes: 45, completed: true,
    });
    await client.query('UPDATE lessons SET instructor_note = $2 WHERE id = $1', [
      lessonId, index < 8 ? 'Steering improving; practise parking and hill starts.'
        : 'Steering steady. Reverse parking and hill starts still need practice.',
    ]);
    for (const [name, rating] of [
      ['Steering', 3], ['Reverse parking', index < 8 ? 2 : 1], ['Hill start', index < 8 ? 2 : 1],
    ] as const) {
      await client.query(
        'INSERT INTO lesson_skill_ratings (lesson_id, skill_id, rating) VALUES ($1, $2, $3)',
        [lessonId, skill.get(name), rating],
      );
    }
  }

  // The learner-licence practice cohort is due during the next seven days.
  for (let number = 1; number <= 10; number += 1) {
    await client.query('UPDATE enrolments SET ll_test_on = $2 WHERE id = $1',
      [learner.get(number)!.enrolmentId, addDays(today, 1 + ((number - 1) % 7))]);
  }
  const insertedQuestions: { id: number; correct: number }[] = [];
  for (const item of questions) {
    const { rows: [row] } = await client.query<{ id: number }>(
      'INSERT INTO quiz_questions (topic, question, options, correct_option) VALUES ($1, $2, $3::jsonb, $4) RETURNING id',
      [item.topic, item.question, JSON.stringify(item.options), item.correct],
    );
    insertedQuestions.push({ id: row.id, correct: item.correct });
  }
  const scores = new Map([[1, 9], [2, 6], [4, 8], [5, 4], [7, 10], [8, 7], [9, 8]]);
  for (const [number, score] of scores) {
    const answers = insertedQuestions.slice(0, 10).map((item, index) => ({
      questionId: item.id, option: index < score ? item.correct : (item.correct + 1) % 4,
    }));
    await client.query(
      'INSERT INTO quiz_attempts (learner_id, total, score, answers, submitted_at) VALUES ($1, 10, $2, $3::jsonb, $4)',
      [learner.get(number)!.id, score, JSON.stringify(answers), instantFromIst(addDays(today, -1), 15 * 60)],
    );
  }

  // Car 7 has a pick-up booking five minutes after the demo clock starts and two later bookings.
  const car7 = vehicle.get('Car 7')!;
  for (const fixture of [
    { number: 7, start: 6 * 60 + 15, pickup: true },
    { number: 8, start: 8 * 60 + 15, pickup: false },
    { number: 9, start: 10 * 60, pickup: false },
  ]) {
    const person = learner.get(fixture.number)!;
    await addLesson(client, office.id, now, gap.minutes, {
      learnerId: person.id, enrolmentId: person.enrolmentId,
      instructorId: instructors[4].id, vehicleId: car7, date: today,
      startMinutes: fixture.start, durationMinutes: 45, pickup: fixture.pickup,
      pickupAddress: fixture.pickup ? 'Demo pickup point 7' : '',
    });
  }

  // A completed Car 7 drive gives the fine tracer a past lesson and a later gap.
  const fineDate = addDays(today, -3);
  const fineLesson = await addLesson(client, office.id, instantFromIst(fineDate, 8 * 60), gap.minutes, {
    learnerId: learner.get(10)!.id, enrolmentId: learner.get(10)!.enrolmentId,
    instructorId: instructors[2].id, vehicleId: car7, date: fineDate,
    startMinutes: 9 * 60, durationMinutes: 45, completed: true,
  });
  await client.query(`
    INSERT INTO fines (vehicle_id, offence_at, description, amount_paise, lesson_id,
      instructor_id, learner_id, traced_by, trace_basis, created_by, created_at)
    VALUES ($1, $2, 'Demo red-light fine during lesson', 100000, $3, $4, $5,
      'system', 'lesson', $6, $7)
  `, [car7, instantFromIst(fineDate, 9 * 60 + 15), fineLesson, instructors[2].id,
    learner.get(10)!.id, office.id, now]);
  await client.query(`
    INSERT INTO fines (vehicle_id, offence_at, description, amount_paise, created_by, created_at)
    VALUES ($1, $2, 'Demo red-light fine between lessons', 100000, $3, $4)
  `, [car7, instantFromIst(fineDate, 10 * 60), office.id, now]);

  await client.query('UPDATE vehicles SET next_service_due_on = $2 WHERE id = $1',
    [vehicle.get('Car 10'), addDays(today, 3)]);
  await client.query('UPDATE vehicles SET insurance_expires_on = $2 WHERE id = $1',
    [vehicle.get('Scooter 3'), addDays(today, 7)]);
  await client.query(`
    INSERT INTO vehicle_services (vehicle_id, service_date, description, cost_paise, created_by, created_at)
    VALUES ($1, $2, 'Demo brake service', 120000, $3, $4),
           ($5, $2, 'Demo scheduled maintenance', 65000, $3, $4)
  `, [car7, addDays(today, -2), office.id, now, vehicle.get('Car 10')]);
  await client.query(`
    INSERT INTO vehicle_fuel (vehicle_id, fuel_date, cost_paise, note, created_by, created_at)
    VALUES ($1, $2, 35000, 'Demo fuel', $3, $4),
           ($5, $2, 18000, 'Demo fuel', $3, $4)
  `, [car7, addDays(today, -1), office.id, now, vehicle.get('Car 10')]);
  await client.query(`
    INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at, ends_at, note, reported_by, created_at)
    VALUES ($1, 'breakdown', $2, $3, 'Demo resolved breakdown', $4, $5)
  `, [vehicle.get('Car 9'), instantFromIst(addDays(today, -4), 8 * 60),
    instantFromIst(addDays(today, -4), 12 * 60), office.id, now]);
}
