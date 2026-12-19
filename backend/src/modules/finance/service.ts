import type { PoolClient } from 'pg';
import { clock } from '../../clock.js';
import { pool, withTransaction } from '../../db/pool.js';
import { conflict, forbidden, notFound } from '../../lib/errors.js';
import type { AuthUser } from '../../middleware/auth.js';
import { puneTimestamp } from '../scheduling/resources.js';
import { invoiceWriters } from './writers.js';
import type { NewLine, Payment } from './schemas.js';

interface Totals {
  schoolPaise: number;
  gstPaise: number;
  governmentPaise: number;
  totalPaise: number;
  paidPaise: number;
  balancePaise: number;
}

type Summary = Totals & {
  id: number; invoiceNo: string; issuedOn: string; learnerId: number; learnerName: string;
};
interface Line { id: number; category: string; description: string; amountPaise: number }
type Receipt = Omit<Payment, 'clientRef'> & { id: number; receiptNo: string; receivedAt: Date };

// Sum the stored lines once per invoice. Joining individual payments to lines would
// multiply both amounts. Tax is already split by the invoice writer.
const summary = `
  SELECT i.id,i.invoice_no AS "invoiceNo",i.issued_on AS "issuedOn",i.learner_id AS "learnerId",
         s.full_name AS "learnerName",fees.school AS "schoolPaise",fees.gst AS "gstPaise",
         fees.government AS "governmentPaise",fees.total AS "totalPaise",receipts.paid AS "paidPaise",
         fees.total-receipts.paid AS "balancePaise"
    FROM invoices i JOIN learners s ON s.id=i.learner_id
    CROSS JOIN LATERAL (
      SELECT coalesce(sum(amount_paise) FILTER (WHERE category NOT IN ('gst','government_fee')),0) school,
             coalesce(sum(amount_paise) FILTER (WHERE category='gst'),0) gst,
             coalesce(sum(amount_paise) FILTER (WHERE category='government_fee'),0) government,
             coalesce(sum(amount_paise),0) total FROM invoice_lines WHERE invoice_id=i.id
    ) fees
    CROSS JOIN LATERAL (
      SELECT coalesce(sum(amount_paise),0) paid FROM payments WHERE invoice_id=i.id
    ) receipts`;

const receiptFields = `id,receipt_no AS "receiptNo",invoice_id AS "invoiceId",
  amount_paise AS "amountPaise",method,reference,received_at AS "receivedAt"`;

function receipt(row: Receipt) {
  return { ...row, receivedAt: puneTimestamp(row.receivedAt) };
}

type Reader = Pick<PoolClient, 'query'>;

export async function balancePaise(client: Reader, learnerId: number): Promise<number> {
  const { rows: [row] } = await client.query<{ balance: number }>(
    `SELECT coalesce(sum("balancePaise"),0)::bigint AS balance FROM (${summary} WHERE i.learner_id=$1) bills`,
    [learnerId],
  );
  return row.balance;
}

// Only staff may ask for all invoices. A parent may pay for some linked learners and not others.
async function permittedLearners(client: Reader, actor: AuthUser, learnerId?: number): Promise<number[] | null> {
  switch (actor.role) {
    case 'owner':
    case 'office':
      return learnerId ? [learnerId] : null;
    case 'learner':
      if (!actor.learnerId || (learnerId && learnerId !== actor.learnerId)) throw forbidden();
      return [actor.learnerId];
    case 'parent': {
      const { rows } = await client.query<{ learner_id: number }>(
        `SELECT learner_id FROM learner_parents
          WHERE parent_user_id=$1 AND pays_for_course AND ($2::int IS NULL OR learner_id=$2)`,
        [actor.id, learnerId],
      );
      if (!rows.length) throw forbidden();
      return rows.map(row => row.learner_id);
    }
    default: throw forbidden();
  }
}

export async function listInvoices(actor: AuthUser, learnerId?: number) {
  const allowed = await permittedLearners(pool, actor, learnerId);
  const { rows } = await pool.query<Summary>(summary +
    ' WHERE ($1::int[] IS NULL OR i.learner_id=ANY($1)) ORDER BY i.issued_on DESC,i.id DESC',
    [allowed]);
  return rows;
}

async function lockInvoice(client: PoolClient, id: number, writing: boolean) {
  const result = await client.query('SELECT FROM invoices WHERE id=$1 FOR ' + (writing ? 'UPDATE' : 'SHARE'), [id]);
  if (!result.rowCount) throw notFound();
}

export interface InvoiceDetail extends Omit<Summary, keyof Totals> {
  lines: Line[];
  totals: Totals;
  payments: ReturnType<typeof receipt>[];
}

export async function invoiceDetail(actor: AuthUser, id: number): Promise<InvoiceDetail> {
  return withTransaction(async (client: PoolClient) => {
    await lockInvoice(client, id, false);
    const { rows: [bill] } = await client.query<Summary>(summary + ' WHERE i.id=$1', [id]);
    await permittedLearners(client, actor, bill.learnerId);
    const { rows: lines } = await client.query<Line>(
      'SELECT id,category,description,amount_paise AS "amountPaise" FROM invoice_lines WHERE invoice_id=$1 ORDER BY id', [id],
    );
    const { rows } = await client.query<Receipt>(
      `SELECT ${receiptFields} FROM payments WHERE invoice_id=$1 ORDER BY received_at,id`, [id],
    );
    const { invoiceNo, issuedOn, learnerName, learnerId, id: invoiceId, ...totals } = bill;
    return { id: invoiceId, invoiceNo, issuedOn, learnerName, learnerId, lines, totals, payments: rows.map(receipt) };
  });
}

export async function addLine(invoiceId: number, line: NewLine) {
  return withTransaction(async (client: PoolClient) => {
    await lockInvoice(client, invoiceId, true);
    if (line.category === 'licence_service') {
      const { addLicenceServiceLine } = await invoiceWriters();
      return addLicenceServiceLine(client, { invoiceId, description: line.description, amountPaise: line.amountPaise });
    }
    const { rows: [saved] } = await client.query<Line>(
      `INSERT INTO invoice_lines(invoice_id,category,description,amount_paise)
       VALUES ($1,'government_fee',$2,$3) RETURNING id,category,description,amount_paise AS "amountPaise"`,
      [invoiceId, line.description, line.amountPaise],
    );
    return saved;
  });
}

function reusedReference() {
  return conflict('CLIENT_REF_IN_USE', 'This payment reference was used for a different payment.');
}

export async function recordPayment(actor: AuthUser, input: Payment) {
  return withTransaction(async (client: PoolClient) => {
    await lockInvoice(client, input.invoiceId, true);
    // Re-read after taking the invoice lock. A retry of the final payment is valid even at zero balance.
    const { rows: [bill] } = await client.query<Summary>(summary + ' WHERE i.id=$1', [input.invoiceId]);
    const { rows: [previous] } = await client.query<Receipt>(
      `SELECT ${receiptFields} FROM payments WHERE client_ref=$1`, [input.clientRef],
    );
    const reference = input.reference ?? '';
    if (previous) {
      if (previous.invoiceId !== input.invoiceId || previous.amountPaise !== input.amountPaise
          || previous.method !== input.method || previous.reference !== reference) throw reusedReference();
      return { created: false, payment: receipt(previous), balancePaise: bill.balancePaise };
    }
    if (input.amountPaise > bill.balancePaise) {
      throw conflict('EXCEEDS_BALANCE', 'The payment exceeds the outstanding balance.', { balancePaise: bill.balancePaise });
    }
    const { rows: [payment] } = await client.query<Receipt>(
      `INSERT INTO payments(invoice_id,amount_paise,method,reference,received_at,recorded_by,client_ref)
       VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (client_ref) DO NOTHING RETURNING ${receiptFields}`,
      [input.invoiceId, input.amountPaise, input.method, reference, clock.now(), actor.id, input.clientRef],
    );
    // A different invoice can race for the same unique reference without sharing our invoice lock.
    if (!payment) throw reusedReference();
    return { created: true, payment: receipt(payment), balancePaise: bill.balancePaise - input.amountPaise };
  });
}

export async function dues() {
  const { rows } = await pool.query(
    `SELECT json_build_object('id',"learnerId",'fullName',"learnerName") AS learner,
            sum("totalPaise")::bigint AS "billedPaise",sum("paidPaise")::bigint AS "paidPaise",
            sum("balancePaise")::bigint AS "balancePaise",
            (SELECT min(t.starts_at) FROM driving_tests t
              WHERE t.learner_id=bills."learnerId" AND t.outcome='scheduled'
                AND NOT t.needs_reschedule AND t.starts_at >= $1) AS "nextTestAt"
       FROM (${summary}) bills GROUP BY "learnerId","learnerName" HAVING sum("balancePaise")>0
       ORDER BY "balancePaise" DESC,"learnerId"`,
    [clock.now()],
  );
  return rows.map(row => ({ ...row, nextTestAt: row.nextTestAt ? puneTimestamp(row.nextTestAt) : null }));
}
