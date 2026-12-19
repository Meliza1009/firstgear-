import { Router } from 'express';
import { z } from 'zod';
import { requireRole } from '../../middleware/auth.js';
import { ownerCsv, ownerReport } from './service.js';

export const reportsRouter = Router();
const owner = requireRole('owner');
const filter = z.strictObject({ period: z.enum(['today', 'week', 'month']) });

reportsRouter.get('/reports/owner', owner, async (req, res) => {
  const { period } = filter.parse(req.query);
  res.set('Cache-Control', 'private, no-store').json(await ownerReport(period));
});

reportsRouter.get('/reports/owner.csv', owner, async (req, res) => {
  const { period } = filter.parse(req.query);
  const report = await ownerReport(period);
  res.set('Cache-Control', 'private, no-store')
    .attachment(`FirstGear-${period}-${report.to}.csv`)
    .type('text/csv').send(ownerCsv(report));
});
