import type { PoolClient } from 'pg';
import { clock } from '../../clock.js';
import { badRequest } from '../../lib/errors.js';
import { splitInclusive } from '../../lib/money.js';
import { istDate } from '../../lib/time.js';

interface EnrolmentInvoiceInput {
  learnerId: number;
  enrolmentId: number;
  courseId: number;
  lessonsPurchased: number;
  governmentFees: { description: string; amountPaise: number }[];
  createdBy: number;
  now: Date;
}

interface ExtraLessonInvoiceInput {
  learnerId: number;
  enrolmentId: number;
  courseId: number;
  pricePaise: number;
  createdBy: number;
  issuedOn: string;
}

interface LicenceServiceLineInput {
  invoiceId: number;
  description: string;
  amountPaise: number;
}

interface Invoice {
  id: number;
  invoiceNo: string;
  totalPaise: number;
}

interface SavedLine {
  id: number;
  category: string;
  description: string;
  amountPaise: number;
}

async function gstRateBp(client: PoolClient): Promise<number> {
  const { rows: [row] } = await client.query<{ rateBp: number }>(`
    SELECT COALESCE((SELECT value::integer FROM settings WHERE key = 'gst_rate_bp'), 1800) AS "rateBp"
  `);
  return row.rateBp;
}

async function newInvoice(client: PoolClient, learnerId: number, enrolmentId: number,
  issuedOn: string, createdBy: number, createdAt: Date): Promise<{ id: number; invoiceNo: string }> {
  const { rows: [invoice] } = await client.query<{ id: number; invoiceNo: string }>(`
    INSERT INTO invoices (learner_id, enrolment_id, issued_on, created_by, created_at)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, invoice_no AS "invoiceNo"
  `, [learnerId, enrolmentId, issuedOn, createdBy, createdAt]);
  return invoice;
}

async function addLine(client: PoolClient, invoiceId: number, category: string,
  description: string, amountPaise: number, courseId?: number): Promise<SavedLine> {
  const { rows: [line] } = await client.query<SavedLine>(`
    INSERT INTO invoice_lines (invoice_id, category, description, amount_paise, course_id)
    VALUES ($1, $2, $3, $4, $5)
    RETURNING id, category, description, amount_paise AS "amountPaise"
  `, [invoiceId, category, description, amountPaise, courseId ?? null]);
  return line;
}

export async function createEnrolmentInvoice(
  client: PoolClient, input: EnrolmentInvoiceInput,
): Promise<Invoice> {
  const { rows: [course] } = await client.query<{
    name: string; pricePaise: number; pricedPerLesson: boolean;
  }>(`SELECT name, price_paise AS "pricePaise", priced_per_lesson AS "pricedPerLesson"
      FROM courses WHERE id = $1`, [input.courseId]);
  if (!course) throw badRequest('BAD_COURSE', 'Choose an existing course.');

  const grossPaise = course.pricedPerLesson
    ? course.pricePaise * input.lessonsPurchased : course.pricePaise;
  const { taxablePaise, gstPaise } = splitInclusive(grossPaise, await gstRateBp(client));
  const invoice = await newInvoice(client, input.learnerId, input.enrolmentId,
    istDate(input.now), input.createdBy, input.now);
  await addLine(client, invoice.id, course.pricedPerLesson ? 'refresher' : 'course_fee',
    course.name, taxablePaise, input.courseId);
  await addLine(client, invoice.id, 'gst', 'GST', gstPaise);
  for (const fee of input.governmentFees) {
    await addLine(client, invoice.id, 'government_fee', fee.description, fee.amountPaise);
  }
  return {
    ...invoice,
    totalPaise: grossPaise + input.governmentFees.reduce((total, fee) => total + fee.amountPaise, 0),
  };
}

export async function createExtraLessonInvoice(
  client: PoolClient, input: ExtraLessonInvoiceInput,
): Promise<Invoice> {
  const { taxablePaise, gstPaise } = splitInclusive(input.pricePaise, await gstRateBp(client));
  const invoice = await newInvoice(client, input.learnerId, input.enrolmentId,
    input.issuedOn, input.createdBy, clock.now());
  await addLine(client, invoice.id, 'extra_lesson', 'Extra lesson', taxablePaise, input.courseId);
  await addLine(client, invoice.id, 'gst', 'GST', gstPaise);
  return { ...invoice, totalPaise: input.pricePaise };
}

export async function addLicenceServiceLine(
  client: PoolClient, input: LicenceServiceLineInput,
): Promise<SavedLine> {
  const { taxablePaise, gstPaise } = splitInclusive(input.amountPaise, await gstRateBp(client));
  const line = await addLine(client, input.invoiceId, 'licence_service',
    input.description, taxablePaise);
  await addLine(client, input.invoiceId, 'gst', 'GST', gstPaise);
  return line;
}
