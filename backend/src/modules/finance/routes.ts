import { Router } from 'express';
import { printInvoice } from './print.js';
import { currentUser, requireRole, STAFF } from '../../middleware/auth.js';
import * as schema from './schemas.js';
import * as finance from './service.js';

export const financeRouter = Router();
const staff = requireRole(...STAFF);
const readers = requireRole(...STAFF, 'learner', 'parent');

financeRouter.get('/invoices', readers, async (req, res) => {
  const { learnerId } = schema.invoiceFilter.parse(req.query);
  res.json(await finance.listInvoices(currentUser(req), learnerId));
});

financeRouter.get('/invoices/:id', readers, async (req, res) => {
  const bill = await finance.invoiceDetail(currentUser(req), schema.invoiceId.parse(req.params).id);
  res.set('Cache-Control', 'private, no-store').json(bill);
});

financeRouter.post('/invoices/:id/lines', staff, async (req, res) => {
  const { id } = schema.invoiceId.parse(req.params);
  res.status(201).json(await finance.addLine(id, schema.newLine.parse(req.body)));
});

financeRouter.post('/payments', staff, async (req, res) => {
  const { created, ...result } = await finance.recordPayment(currentUser(req), schema.payment.parse(req.body));
  res.status(created ? 201 : 200).json(result);
});

financeRouter.get('/dues', staff, async (_req, res) => {
  res.json(await finance.dues());
});

financeRouter.get('/invoices/:id/print', readers, async (req, res) => {
  const bill = await finance.invoiceDetail(currentUser(req), schema.invoiceId.parse(req.params).id);
  res.set('Cache-Control', 'private, no-store').type('html').send(printInvoice(bill));
});
