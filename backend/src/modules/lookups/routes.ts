import { Router } from 'express';
import { z } from 'zod';
import type { Core } from '../../app.js';
import { idParams, vehicleType } from '../../lib/validation.js';
import * as schema from './schemas.js';
import * as lookups from './service.js';

const settingParams = z.object({ key: z.string() });
const filter = z.object({ vehicleType: vehicleType.optional() });

export function lookupsRouter({ db, auth }: Pick<Core, 'db' | 'auth'>) {
  const router = Router();
  const { pool } = db;
  const owner = auth.requireRole('owner');
  router.get('/courses', async (_req, res) => res.json(await lookups.courses(pool)));
  router.patch('/courses/:id', owner, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { pricePaise } = schema.coursePrice.parse(req.body);
    res.json(await lookups.priceCourse(pool, auth.currentUser(req), id, pricePaise));
  });
  router.get('/settings', async (_req, res) => res.json(await lookups.settings(pool)));
  router.put('/settings/:key', owner, async (req, res) => {
    const { key } = settingParams.parse(req.params);
    const setting = schema.setting(key, req.body);
    res.json(await lookups.updateSetting(db, auth.currentUser(req), setting));
  });
  router.get('/skills', async (req, res) => {
    res.json(await lookups.skills(pool, filter.parse(req.query).vehicleType));
  });
  router.get('/instructors', auth.requireRole('owner', 'office', 'instructor'), async (req, res) => {
    res.json(await lookups.instructors(pool, auth.currentUser(req)));
  });
  router.post('/instructors', owner, async (req, res) => {
    const data = schema.instructor.parse(req.body);
    const instructor = await lookups.addInstructor(db, auth.currentUser(req), data);
    res.set('Cache-Control', 'no-store').status(201).json(instructor);
  });
  router.patch('/instructors/:id', owner, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const data = schema.instructorChanges.parse(req.body);
    res.json(await lookups.editInstructor(db, auth.currentUser(req), id, data));
  });
  return router;
}
