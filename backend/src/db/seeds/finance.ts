import type { PoolClient } from 'pg';
import { addDays, instantFromIst, istDate } from '../../lib/time.js';
import {
  addLicenceServiceLine, createEnrolmentInvoice, createExtraLessonInvoice,
} from '../../modules/finance/invoice.js';

interface CourseBill {
  invoiceId: number;
  enrolmentId: number;
  learnerId: number;
  courseId: number;
  fullName: string;
  learnerCode: string;
  email: string;
}

// Use the same invoice writers as the school. The two government amounts are
// illustrative only, separate from the taxable licence assistance charge.
export async function seedFinance(client: PoolClient, now: Date, officeId: number): Promise<void> {
  const today = istDate(now);
  const daysAgo = (days: number, minutes: number) => instantFromIst(addDays(today, -days), minutes);
  const { rows } = await client.query<CourseBill>(`
    SELECT i.id AS "invoiceId", e.id AS "enrolmentId", e.course_id AS "courseId",
           l.id AS "learnerId", l.learner_code AS "learnerCode", l.full_name AS "fullName", l.email
      FROM learners l JOIN enrolments e ON e.learner_id=l.id
      JOIN invoices i ON i.enrolment_id=e.id
     WHERE e.enquiry_id IS NOT NULL
  `);
  const bills = new Map(rows.map(row => [row.email, row]));
  function original(number: number) {
    const bill = bills.get(`learner${number === 1 ? '' : number}@firstgear.demo`);
    if (!bill) throw new Error(`Missing original bill for demo learner ${number}.`);
    return bill;
  }

  const serviceBill = original(7);
  await addLicenceServiceLine(client, {
    invoiceId: serviceBill.invoiceId, description: 'Licence application assistance', amountPaise: 59_000,
  });
  await client.query(`
    INSERT INTO invoice_lines (invoice_id, category, description, amount_paise)
    VALUES ($1, 'government_fee', 'Application fee (sample)', 15000),
           ($1, 'government_fee', 'Driving test fee (sample)', 20000)
  `, [serviceBill.invoiceId]);

  // An existing scooter learner returns for three car refresher lessons.
  const returning = original(14);
  const enrolledAt = daysAgo(1, 16 * 60);
  const { rows: [refresher] } = await client.query<{ id: number; courseId: number }>(`
    INSERT INTO enrolments (learner_id, course_id, vehicle_type, lessons_purchased, form_text, enrolled_at, created_by)
    SELECT $1, id, 'car', 3, $2, $3, $4 FROM courses WHERE code='refresher'
    RETURNING id, course_id AS "courseId"
  `, [returning.learnerId,
    `I, ${returning.fullName} (${returning.learnerCode}), enrol in Refresher at FirstGear for 3 car lessons of 60 minutes each.`,
    enrolledAt, officeId]);
  const refresherInvoice = await createEnrolmentInvoice(client, {
    enrolmentId: refresher.id, learnerId: returning.learnerId, courseId: refresher.courseId,
    lessonsPurchased: 3, governmentFees: [], createdBy: officeId, now: enrolledAt,
  });

  const extra = original(12);
  const extraInvoice = await createExtraLessonInvoice(client, {
    learnerId: extra.learnerId, enrolmentId: extra.enrolmentId, courseId: extra.courseId,
    pricePaise: 45_000, createdBy: officeId, issuedOn: today,
  });
  // The writer timestamps with the running clock. Anchor the fixture to the seed
  // instant so it cannot postdate its payment or cross midnight during a seed.
  await client.query('UPDATE invoices SET created_at=$1 WHERE id=$2', [now, extraInvoice.id]);

  // The parent sees the part-paid first bill. Learner 4 has paid nothing.
  // Learner 13's Car + Licence bill has exactly ₹5,250 left for the demo.
  const receipts: [number, number, 'cash' | 'card' | 'upi', Date][] = [
    [original(1).invoiceId, 375_000, 'cash', daysAgo(24, 640)],
    [original(12).invoiceId, 750_000, 'upi', daysAgo(22, 845)],
    [original(13).invoiceId, 525_000, 'upi', daysAgo(6, 695)],
    [original(5).invoiceId, 300_000, 'cash', daysAgo(5, 500)],
    [original(3).invoiceId, 750_000, 'card', daysAgo(5, 585)],
    [original(11).invoiceId, 1_050_000, 'cash', daysAgo(5, 940)],
    [serviceBill.invoiceId, 844_000, 'card', daysAgo(4, 535)],
    [original(6).invoiceId, 500_000, 'upi', daysAgo(4, 710)],
    [original(2).invoiceId, 750_000, 'upi', daysAgo(3, 450)],
    [original(10).invoiceId, 750_000, 'cash', daysAgo(3, 715)],
    [original(9).invoiceId, 250_000, 'card', daysAgo(3, 885)],
    [original(14).invoiceId, 350_000, 'cash', daysAgo(2, 615)],
    [original(15).invoiceId, 350_000, 'upi', daysAgo(2, 635)],
    [original(5).invoiceId, 450_000, 'card', daysAgo(1, 505)],
    [original(8).invoiceId, 750_000, 'upi', daysAgo(1, 785)],
    [refresherInvoice.id, 105_000, 'card', daysAgo(1, 965)],
    [extraInvoice.id, 45_000, 'card', now],
  ];
  for (const [index, [invoiceId, amount, method, receivedAt]] of receipts.entries()) {
    await client.query(`
      INSERT INTO payments (invoice_id, amount_paise, method, reference, client_ref, received_at, recorded_by)
      VALUES ($1,$2,$3,$4,$5,$6,$7)
    `, [invoiceId, amount, method, method === 'cash' ? '' : `DEMO-${method.toUpperCase()}-${index + 1}`,
      `demo-receipt-${index + 1}`, receivedAt, officeId]);
  }
}
