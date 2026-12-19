import { afterAll, beforeEach, expect, it } from 'vitest';
import { api, closeDatabase, createUser, resetDatabase } from '../helpers.js';
import { operationsFixture } from '../operations.js';
import { clock } from '../../src/clock.js';
import { pool } from '../../src/db/pool.js';

beforeEach(resetDatabase);
afterAll(closeDatabase);

async function invoice(learner: { id: number; enrolmentId: number }) {
  const { rows: [bill] } = await pool.query<{ id: number; invoiceNo: string }>(
    `INSERT INTO invoices(learner_id, enrolment_id, issued_on, created_at)
     VALUES ($1,$2,'2026-12-21',$3) RETURNING id, invoice_no AS "invoiceNo"`,
    [learner.id, learner.enrolmentId, clock.now()]);
  await pool.query(
    `INSERT INTO invoice_lines(invoice_id, category, description, amount_paise)
     VALUES ($1,'course_fee','Car + Licence',889831), ($1,'gst','GST',160169)`, [bill.id]);
  return bill;
}

function pay(auth: string, invoiceId: number, amountPaise: number, method: 'cash' | 'card' | 'upi') {
  return api().post('/api/payments').set('Authorization', auth).send({ invoiceId, amountPaise, method });
}

it('A19 shows separate school, sample GST and government amounts in the API and printed bill', async () => {
  const { learners: [learner], office } = await operationsFixture();
  const bill = await invoice(learner);
  const url = `/api/invoices/${bill.id}`;
  await api().post(`${url}/lines`).set('Authorization', office.auth).send({
    category: 'government_fee', amountPaise: 25000, description: 'RTO <fees> & forms',
  }).expect(201);
  const totals = {
    schoolPaise: 889831, gstPaise: 160169, governmentPaise: 25000,
    totalPaise: 1075000, paidPaise: 0, balancePaise: 1075000,
  };
  const { body } = await api().get(url).set('Authorization', learner.auth).expect(200);
  expect(body.totals).toEqual(totals);
  expect(body.lines).toHaveLength(3);
  expect(body.payments).toEqual([]);
  const list = await api().get('/api/invoices').set('Authorization', learner.auth).expect(200);
  expect(list.body).toMatchObject([{ ...bill, ...totals, learnerId: learner.id, issuedOn: '2026-12-21' }]);

  const printed = await api().get(`${url}/print`).set('Authorization', learner.auth).expect(200).expect('Content-Type', /text\/html/);
  expect(printed.text).toContain(bill.invoiceNo);
  expect(printed.text).toContain('RTO &lt;fees&gt; &amp; forms');
  expect(printed.text).not.toContain('<fees>');
  const text = printed.text.replace(/<[^>]+>/g, ' ').replace(/,/g, '').replace(/\s+/g, ' ');
  expect(text).toMatch(/school.{0,40}8898\.31/i);
  expect(text).toMatch(/sample.{0,30}gst|gst.{0,30}sample/i);
  expect(text).toMatch(/gst.{0,40}1601\.69/i);
  expect(text).toMatch(/government.{0,40}250\b/i);
  expect(text).toContain('10750');
});

it('A20 collects two ₹5,250 instalments, retains the methods and rejects an overpayment', async () => {
  const { learners: [learner], office } = await operationsFixture();
  const bill = await invoice(learner);
  const first = await pay(office.auth, bill.id, 525000, 'upi').expect(201);
  expect(first.body).toMatchObject({ balancePaise: 525000, payment: { method: 'upi', amountPaise: 525000 } });
  const final = await pay(office.auth, bill.id, 525000, 'card').expect(201);
  expect(final.body).toMatchObject({ balancePaise: 0, payment: { method: 'card', amountPaise: 525000 } });
  const rejected = await pay(office.auth, bill.id, 1, 'cash').expect(409);
  expect(rejected.body).toMatchObject({ code: 'EXCEEDS_BALANCE', details: { balancePaise: 0 } });

  const { body } = await api().get(`/api/invoices/${bill.id}`).set('Authorization', office.auth).expect(200);
  expect(body.totals).toMatchObject({ totalPaise: 1050000, paidPaise: 1050000, balancePaise: 0 });
  expect(body.payments).toHaveLength(2);
  expect(body.payments.map((p: { method: string }) => p.method).sort()).toEqual(['card', 'upi']);
  for (const payment of body.payments) expect(Date.parse(payment.receivedAt)).toBe(clock.now().getTime());
});

it('A20 serializes competing payments against the same invoice balance', async () => {
  const { learners: [learner], office } = await operationsFixture();
  const bill = await invoice(learner);
  const results = await Promise.all([
    pay(office.auth, bill.id, 700000, 'upi'), pay(office.auth, bill.id, 700000, 'cash'),
  ]);
  expect(results.map(r => r.status).sort()).toEqual([201, 409]);
  expect(results.find(r => r.status === 201)?.body.balancePaise).toBe(350000);
  expect(results.find(r => r.status === 409)?.body).toMatchObject({
    code: 'EXCEEDS_BALANCE', details: { balancePaise: 350000 },
  });
  const payments = await pool.query('SELECT amount_paise FROM payments WHERE invoice_id=$1', [bill.id]);
  expect(payments.rows).toEqual([{ amount_paise: 700000 }]);
});

it('A21 aggregates bills and payments independently per learner, largest balance first', async () => {
  const { office, learners: [a, b, c] } = await operationsFixture({ learners: 3 });
  const first = await invoice(a);
  await pay(office.auth, first.id, 500000, 'cash').expect(201);
  await pay(office.auth, first.id, 300000, 'card').expect(201);
  await pay(office.auth, (await invoice(a)).id, 450000, 'upi').expect(201);
  await pay(office.auth, (await invoice(b)).id, 100000, 'upi').expect(201);
  await pay(office.auth, (await invoice(c)).id, 1050000, 'cash').expect(201);
  const { body } = await api().get('/api/dues').set('Authorization', office.auth).expect(200);
  expect(body).toMatchObject([
    { learner: { id: b.id, fullName: 'Test learner 2' }, billedPaise: 1050000, paidPaise: 100000, balancePaise: 950000 },
    { learner: { id: a.id, fullName: 'Test learner 1' }, billedPaise: 2100000, paidPaise: 1250000, balancePaise: 850000 },
  ]);
});

it('limits invoice reads and printing to staff and the billed learner, with payments for staff only', async () => {
  const { learners: [a, b], instructors: [teacher] } = await operationsFixture();
  const parent = await createUser('parent');
  const owner = await createUser('owner');
  const bill = await invoice(a);
  const url = `/api/invoices/${bill.id}`;
  await api().get(`${url}/print`).expect(401);
  await api().get(`${url}/print`).set('Authorization', owner.auth).expect(200);
  await api().get('/api/invoices').set('Authorization', b.auth).expect(200, []);
  for (const actor of [b, teacher, parent]) {
    await api().get('/api/invoices').query({ learnerId: a.id }).set('Authorization', actor.auth).expect(403);
    await api().get(url).set('Authorization', actor.auth).expect(403);
    await api().get(`${url}/print`).set('Authorization', actor.auth).expect(403);
  }
  await api().get('/api/dues').set('Authorization', a.auth).expect(403);
  await pay(a.auth, bill.id, 100, 'cash').expect(403);
  await api().post(`${url}/lines`).set('Authorization', a.auth).send({
    category: 'government_fee', description: 'Application', amountPaise: 5000,
  }).expect(403);
});
