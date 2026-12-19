import { Router } from 'express';
import { z } from 'zod';
import type { Core } from '../../app.js';
import { vehicleType } from '../../lib/validation.js';
import * as lookups from './service.js';

const filter = z.object({ vehicleType: vehicleType.optional() });

export function lookupsRouter({ db: { pool }, auth }: Pick<Core, 'db' | 'auth'>) {
  const router = Router();
  router.get('/courses', async (_req, res) => res.json(await lookups.courses(pool)));
  router.get('/settings', async (_req, res) => res.json(await lookups.settings(pool)));
  router.get('/skills', async (req, res) => {
    res.json(await lookups.skills(pool, filter.parse(req.query).vehicleType));
  });
  router.get('/instructors', auth.requireRole('owner', 'office', 'instructor'), async (req, res) => {
    res.json(await lookups.instructors(pool, auth.currentUser(req)));
  });
  return router;
}
