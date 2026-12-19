import { randomUUID } from 'node:crypto';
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
  return api().post('/api/payments').set('Authorization', auth).send({ invoiceId, amountPaise, method, clientRef: randomUUID() });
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
  expect(text).toContain('SAC 999294');
  expect(text).toMatch(/CGST 9% .*?800\.84/);
  expect(text).toMatch(/SGST 9% .*?800\.85/);
});

it('rejects null characters in payment and invoice inputs without changing the balance', async () => {
  const { learners: [learner], office } = await operationsFixture();
  const { id } = await invoice(learner);
  const post = (path: string) => api().post(path).set('Authorization', office.auth);
  const payment = { invoiceId: id, method: 'upi', amountPaise: 100, clientRef: randomUUID() };
  for (const field of ['reference', 'clientRef']) {
    const { body } = await post('/api/payments').send({ ...payment, [field]: 'desk\0note' }).expect(400);
    expect(body).toMatchObject({ code: 'VALIDATION_ERROR', details: [{ path: field }] });
  }
  const path = `/api/invoices/${id}`;
  const result = await post(`${path}/lines`).send({
    category: 'government_fee', description: 'RTO\0fee', amountPaise: 100,
  }).expect(400);
  expect(result.body.details).toMatchObject([{ path: 'description' }]);
  const bill = await api().get(path).set('Authorization', office.auth).expect(200);
  expect(bill.body.totals).toMatchObject({ balancePaise: 1050000, paidPaise: 0 });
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

it('denies invoice reads and printing to unrelated users, with payments for staff only', async () => {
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

it('A29 returns one receipt for two concurrent sends, even when the first pays in full', async () => {
  const { office, learners: [learner] } = await operationsFixture();
  const bill = await invoice(learner);
  const send = (body: object) => api().post('/api/payments').set('Authorization', office.auth).send(body);
  const fields = { invoiceId: bill.id, amountPaise: 1050000, method: 'upi', reference: 'Demo 123' };
  await send(fields).expect(400);
  await send({ ...fields, clientRef: '  ' }).expect(400);
  const request = { ...fields, clientRef: randomUUID() };
  const results = await Promise.all([send(request), send(request)]);
  expect(results.map(r => r.status).sort()).toEqual([200, 201]);
  expect(results[0].body).toEqual(results[1].body);
  expect(results[0].body.balancePaise).toBe(0);
  expect(results[0].body.payment.receiptNo).toBeTruthy();
  const { rows } = await pool.query('SELECT receipt_no FROM payments WHERE invoice_id=$1', [bill.id]);
  expect(rows).toEqual([{ receipt_no: results[0].body.payment.receiptNo }]);
  await send({ ...request, method: 'cash' }).expect(409);
  await send({ ...request, invoiceId: (await invoice(learner)).id }).expect(409);
});

it('A34 allows read-only billing for just the learners this parent pays for', async () => {
  const { learners: [a, b] } = await operationsFixture();
  const parent = await createUser('parent');
  const paidFor = await invoice(a);
  const other = await invoice(b);
  await pool.query(
    `INSERT INTO learner_parents (parent_user_id, learner_id, pays_for_course)
     VALUES ($1,$2,true), ($1,$3,false)`, [parent.id, a.id, b.id],
  );
  const read = (path: string) => api().get('/api/invoices' + path).set('Authorization', parent.auth);
  expect((await read('').expect(200)).body).toMatchObject([{ id: paidFor.id, learnerId: a.id }]);
  await read(`?learnerId=${a.id}`).expect(200);
  await read(`?learnerId=${b.id}`).expect(403);
  for (const suffix of ['', '/print']) {
    await read(`/${paidFor.id}${suffix}`).expect(200);
    await read(`/${other.id}${suffix}`).expect(403);
  }
  await pay(parent.auth, paidFor.id, 100, 'cash').expect(403);
  await api().post(`/api/invoices/${paidFor.id}/lines`).set('Authorization', parent.auth).send({}).expect(403);
  await api().get('/api/dues').set('Authorization', parent.auth).expect(403);
});

it('CS6 lists the upcoming scheduled driving test with each learner’s outstanding balance', async () => {
  const { office, learners: [learner] } = await operationsFixture();
  await invoice(learner);
  const nextTestAt = '2026-12-23T08:00:00+05:30';
  await pool.query(
    `WITH licence AS (
       INSERT INTO learner_licences(learner_id, vehicle_type, issued_on) VALUES ($1,'car','2026-10-01')
       RETURNING id
     ) INSERT INTO driving_tests(learner_id, enrolment_id, licence_id, starts_at, ends_at, attempt_no)
       SELECT $1, $2, id, $3::timestamptz, $3::timestamptz + interval '2 hours', 1 FROM licence`,
    [learner.id, learner.enrolmentId, nextTestAt],
  );
  const getDues = () => api().get('/api/dues').set('Authorization', office.auth).expect(200);
  expect((await getDues()).body).toMatchObject([{ nextTestAt, balancePaise: 1050000 }]);
  await pool.query('UPDATE driving_tests SET needs_reschedule=true WHERE learner_id=$1', [learner.id]);
  expect((await getDues()).body).toMatchObject([{ nextTestAt: null }]);
});
