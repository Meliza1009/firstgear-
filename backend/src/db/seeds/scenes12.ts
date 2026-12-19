import type { PoolClient } from 'pg';
import { createEnrolmentInvoice } from '../../modules/finance/invoice.js';
import { addDays, instantFromIst, istDate, istMinutes } from '../../lib/time.js';

interface CourseRow {
  id: number;
  code: string;
  name: string;
  vehicleType: 'car' | 'scooter';
  lessonsIncluded: number;
  lessonMinutes: number;
}

interface LessonFixture {
  learnerId: number;
  enrolmentId?: number;
  instructorId: number;
  vehicleId: number;
  date: string;
  startMinutes: number;
  durationMinutes: number;
  pickup?: boolean;
  pickupAddress?: string;
  completed?: boolean;
}

export async function addLesson(client: PoolClient, officeId: number, createdAt: Date,
  gapMinutes: number, fixture: LessonFixture): Promise<number> {
  const startsAt = instantFromIst(fixture.date, fixture.startMinutes);
  const endsAt = instantFromIst(fixture.date, fixture.startMinutes + fixture.durationMinutes);
  const completedAt = fixture.completed ? endsAt : null;
  const { rows: [lesson] } = await client.query<{ id: number }>(`
    INSERT INTO lessons (
      learner_id, enrolment_id, kind, instructor_id, vehicle_id, starts_at, ends_at,
      pickup, pickup_address, status, actual_minutes, pay_rate_paise, completed_at,
      created_by, created_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
    RETURNING id
  `, [
    fixture.learnerId, fixture.enrolmentId ?? null, fixture.enrolmentId ? 'course' : 'trial',
    fixture.instructorId, fixture.vehicleId, startsAt, endsAt, fixture.pickup ?? false,
    fixture.pickupAddress ?? '', fixture.completed ? 'completed' : 'booked',
    fixture.completed ? fixture.durationMinutes : null,
    fixture.completed ? 30000 : null, completedAt, officeId, createdAt,
  ]);

  const resourceStartsAt = fixture.pickup
    ? instantFromIst(fixture.date, fixture.startMinutes - gapMinutes) : startsAt;
  const resourceEndsAt = fixture.pickup
    ? instantFromIst(fixture.date, fixture.startMinutes + fixture.durationMinutes + gapMinutes) : endsAt;
  await client.query(`
    INSERT INTO reservations (instructor_id, vehicle_id, learner_id, during, lesson_id)
    VALUES
      ($1, NULL, NULL, tstzrange($5, $6, '[)'), $4),
      (NULL, $2, NULL, tstzrange($5, $6, '[)'), $4),
      (NULL, NULL, $3, tstzrange($7, $8, '[)'), $4)
  `, [fixture.instructorId, fixture.vehicleId, fixture.learnerId, lesson.id,
    resourceStartsAt, resourceEndsAt, startsAt, endsAt]);
  return lesson.id;
}

const studentNames = [
  'Ananya Patil', 'Rhea Kulkarni', 'Tejas Joshi', 'Meera Iyer', 'Yash Sane',
  'Aakash Bhat', 'Ishaan Pawar', 'Kavya Desai', 'Sameer Shaikh', 'Shreya Rao',
  'Neha Kulkarni', 'Arnav Shah', 'Rohan More', 'Tara Bose', 'Manav Dubey',
  'Avni Kale', 'Aarav Menon',
];

export type School = Awaited<ReturnType<typeof seedScenes12>>;

export async function seedScenes12(client: PoolClient, now: Date, passwordHash: string) {
  const today = istDate(now);
  const bookingDate = istMinutes(now) < 7 * 60 ? today : addDays(today, 1);
  const yesterday = addDays(today, -1);
  const enquiryDate = addDays(bookingDate, -8);
  const enquiryAt = instantFromIst(enquiryDate, 10 * 60);
  const { rows: [office] } = await client.query<{ id: number }>(
    "SELECT id FROM users WHERE email = 'office@firstgear.demo'",
  );
  const { rows: courseRows } = await client.query<CourseRow>(`
    SELECT id, code, name, vehicle_type AS "vehicleType",
           lessons_included AS "lessonsIncluded", lesson_minutes AS "lessonMinutes"
    FROM courses WHERE code IN ('two_wheeler', 'car_learner', 'car_licence')
  `);
  const courseByCode = new Map(courseRows.map((course) => [course.code, course]));
  const { rows: instructorRows } = await client.query<{ id: number }>(
    'SELECT id FROM instructors ORDER BY id',
  );
  const { rows: vehicleRows } = await client.query<{ id: number; label: string }>(
    'SELECT id, label FROM vehicles',
  );
  const vehicleByLabel = new Map(vehicleRows.map((vehicle) => [vehicle.label, vehicle.id]));
  const { rows: [gap] } = await client.query<{ minutes: number }>(
    "SELECT value::integer AS minutes FROM settings WHERE key = 'pickup_gap_minutes'",
  );
  if (!office || courseByCode.size !== 3 || instructorRows.length !== 10 || vehicleRows.length !== 18 || !gap) {
    throw new Error('Base demo data is incomplete.');
  }
  await client.query('UPDATE users SET created_at = $1', [instantFromIst(addDays(today, -100), 540)]);

  const fatherBirth = await client.query<{ birthOn: string }>(
    "SELECT ($1::date - INTERVAL '18 years')::date AS \"birthOn\"", [today],
  );
  const sceneOne = [
    { name: 'Anika Menon', phone: '0000002001', birthOn: '2005-04-12',
      source: 'call', vehicleType: 'scooter', courseCode: 'two_wheeler', wantsTrial: false,
      status: 'open', followUpOn: addDays(today, 1), notes: 'College student asking about scooter lessons.' },
    { name: 'Dev Nair', phone: '0000002002', birthOn: '1999-03-15',
      source: 'call', vehicleType: 'car', courseCode: 'car_learner', wantsTrial: true,
      status: 'open', followUpOn: addDays(today, 1), notes: 'Office worker asking for a trial lesson.' },
    { name: 'Riya Kapoor', phone: '0000002003', birthOn: '2003-05-04',
      source: 'walk_in', vehicleType: 'car', courseCode: 'car_licence', wantsTrial: true,
      status: 'trial_booked', followUpOn: today, notes: 'Trial completed; ready to enrol.' },
    { name: 'Arjun Nair', phone: '0000002004', birthOn: fatherBirth.rows[0].birthOn,
      source: 'walk_in', vehicleType: 'car', courseCode: 'car_licence', wantsTrial: false,
      status: 'open', followUpOn: addDays(today, 1), notes: 'Father enquired for his 18-year-old son.',
      enquirerName: 'Satish Nair', enquirerPhone: '0000002014' },
    { name: 'Kabir Singh', phone: '0000002005', birthOn: '2002-07-08',
      source: 'whatsapp', vehicleType: 'car', courseCode: 'car_learner', wantsTrial: false,
      status: 'open', followUpOn: addDays(today, -1), notes: 'Follow-up is overdue.' },
  ] as const;

  let trialLearnerId = 0;
  for (const lead of sceneOne) {
    const course = courseByCode.get(lead.courseCode)!;
    const { rows: [learner] } = await client.query<{ id: number }>(`
      INSERT INTO learners (full_name, phone, date_of_birth, created_at)
      VALUES ($1, $2, $3, $4) RETURNING id
    `, [lead.name, lead.phone, lead.birthOn, enquiryAt]);
    await client.query(`
      INSERT INTO enquiries (
        learner_id, source, vehicle_type, course_id, wants_trial, notes, status,
        follow_up_on, enquirer_name, enquirer_phone, created_by, created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    `, [learner.id, lead.source, lead.vehicleType, course.id, lead.wantsTrial,
      lead.notes, lead.status, lead.followUpOn, 'enquirerName' in lead ? lead.enquirerName : '',
      'enquirerPhone' in lead ? lead.enquirerPhone : '', office.id, enquiryAt]);
    if (lead.name === 'Riya Kapoor') trialLearnerId = learner.id;
  }

  await addLesson(client, office.id, instantFromIst(yesterday, 9 * 60), gap.minutes, {
    learnerId: trialLearnerId, instructorId: instructorRows[0].id,
    vehicleId: vehicleByLabel.get('Car 1')!, date: yesterday,
    startMinutes: 10 * 60, durationMinutes: 45, completed: true,
  });

  const students = [];
  const pickupPoints: Record<number, string> = { 1: 'Kothrud bus depot', 5: 'Baner Road library', 7: 'Aundh post office' };
  for (let number = 1; number <= studentNames.length; number += 1) {
    const name = studentNames[number - 1];
    const graduate = number > 15;
    const enrolledDate = graduate ? addDays(today, -70)
      : [1, 12].includes(number) ? addDays(today, -25)
      : [9, 11, 13].includes(number) ? addDays(today, -12) : addDays(bookingDate, -7);
    const enrolledAt = instantFromIst(enrolledDate, 600);
    const appliedAt = instantFromIst(addDays(enrolledDate, -1), 600);
    const phone = `000001${String(number).padStart(4, '0')}`;
    const email = number === 1 ? 'learner@firstgear.demo' : `learner${number}@firstgear.demo`;
    const courseCode = [14, 15].includes(number) ? 'two_wheeler'
      : [11, 13].includes(number) || graduate ? 'car_licence' : 'car_learner';
    const course = courseByCode.get(courseCode)!;
    const wantsPickup = [1, 5, 7].includes(number);
    const wantsWomanInstructor = [2, 8].includes(number);
    const pickupAddress = pickupPoints[number] ?? '';
    let userId: number;
    if (number === 1) {
      const { rows: [user] } = await client.query<{ id: number }>(`
        UPDATE users SET full_name = $1, phone = $2, created_at = $4 WHERE email = $3 RETURNING id
      `, [name, phone, email, appliedAt]);
      userId = user.id;
    } else {
      const { rows: [user] } = await client.query<{ id: number }>(`
        INSERT INTO users (email, password_hash, full_name, phone, role, created_at)
        VALUES ($1, $2, $3, $4, 'learner', $5) RETURNING id
      `, [email, passwordHash, name, phone, appliedAt]);
      userId = user.id;
    }
    const { rows: [learner] } = await client.query<{ id: number; learnerCode: string }>(`
      INSERT INTO learners (user_id, full_name, phone, email, date_of_birth, address, created_at)
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id, learner_code AS "learnerCode"
    `, [userId, name, phone, email, `${1993 + number % 12}-05-${String(10 + number)}`, pickupAddress, appliedAt]);
    const { rows: [enquiry] } = await client.query<{ id: number }>(`
      INSERT INTO enquiries (
        learner_id, source, vehicle_type, course_id, pickup_address, status,
        created_by, created_at
      ) VALUES ($1, $2, $3, $4, $5, 'enrolled', $6, $7) RETURNING id
    `, [learner.id, number % 3 === 0 ? 'whatsapp' : 'call', course.vehicleType,
      course.id, pickupAddress, office.id, appliedAt]);
    const formText = `I, ${name} (${learner.learnerCode}), enrol in ${course.name} at FirstGear `
      + `for ${course.lessonsIncluded} ${course.vehicleType} lessons of ${course.lessonMinutes} minutes each.`;
    const { rows: [enrolment] } = await client.query<{ id: number }>(`
      INSERT INTO enrolments (
        learner_id, course_id, enquiry_id, vehicle_type, lessons_purchased,
        wants_pickup, pickup_address, wants_woman_instructor, form_text,
        enrolled_at, created_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id
    `, [learner.id, course.id, enquiry.id, course.vehicleType, course.lessonsIncluded,
      wantsPickup, pickupAddress, wantsWomanInstructor, formText, enrolledAt, office.id]);
    const invoice = await createEnrolmentInvoice(client, {
      learnerId: learner.id, enrolmentId: enrolment.id, courseId: course.id,
      lessonsPurchased: course.lessonsIncluded, governmentFees: [],
      createdBy: office.id, now: enrolledAt,
    });
    if (graduate) {
      await client.query(`
        INSERT INTO payments (invoice_id, amount_paise, method, client_ref, received_at, recorded_by)
        VALUES ($1, $2, 'upi', $3, $4, $5)
      `, [invoice.id, invoice.totalPaise, `graduate-${number}`, enrolledAt, office.id]);
    }
    students.push({ learnerId: learner.id, enrolmentId: enrolment.id, userId, pickupAddress, enrolledAt,
      vehicleType: course.vehicleType, duration: course.lessonMinutes });
  }

  const { rows: [parent] } = await client.query<{ id: number }>(
    "SELECT id FROM users WHERE email = 'parent@firstgear.demo'",
  );
  await client.query(`
    INSERT INTO learner_parents (learner_id, parent_user_id, pays_for_course)
    VALUES ($1, $2, true)
  `, [students[0].learnerId, parent.id]);

  for (let number = 1; number <= 4; number += 1) {
    // Leave the primary learner free to compete for the final 7 AM slot.
    const learner = students[number === 1 ? 6 : number - 1];
    await addLesson(client, office.id, now, gap.minutes, {
      learnerId: learner.learnerId, enrolmentId: learner.enrolmentId,
      instructorId: instructorRows[number - 1].id,
      vehicleId: vehicleByLabel.get(`Car ${number}`)!, date: bookingDate,
      startMinutes: 7 * 60, durationMinutes: 45, pickup: number === 1,
      pickupAddress: learner.pickupAddress,
    });
  }
  await addLesson(client, office.id, now, gap.minutes, {
    learnerId: students[4].learnerId, enrolmentId: students[4].enrolmentId,
    instructorId: instructorRows[0].id, vehicleId: vehicleByLabel.get('Car 1')!,
    date: bookingDate, startMinutes: 8 * 60 + 15, durationMinutes: 45,
    pickup: true, pickupAddress: students[4].pickupAddress,
  });

  await client.query(`
    INSERT INTO instructor_absences (instructor_id, starts_at, ends_at, reason, created_by, created_at)
    VALUES ($1, $2, $3, $4, $5, $6)
  `, [instructorRows[5].id, instantFromIst(bookingDate, 6 * 60),
    instantFromIst(bookingDate, 13 * 60), 'Morning leave', office.id, now]);
  await client.query(`
    INSERT INTO vehicle_unavailability (vehicle_id, kind, starts_at, ends_at, note, reported_by, created_at)
    VALUES ($1, 'garage', $2, $3, $4, $5, $6)
  `, [vehicleByLabel.get('Car 12')!, instantFromIst(bookingDate, 6 * 60),
    instantFromIst(bookingDate, 13 * 60), 'Routine service', office.id, now]);

  return { today, bookingDate, officeId: office.id, students, instructorIds: instructorRows.map(row => row.id),
    vehicleByLabel, gapMinutes: gap.minutes };
}
