import { Router } from 'express';
import type { Core } from '../../app.js';
import { idParams } from '../../lib/validation.js';
import {
  bookingSchema, licenceSchema, moveSchema, outcomeSchema, reviewSchema, testTimeSchema,
} from './schemas.js';
import {
  addLicence, addReview, bookOrMove, cancelTest, getLicence, listTracker, recordOutcome, testCars,
} from './service.js';

export function licensingRouter(deps: Pick<Core, 'db' | 'auth' | 'reservations'>): Router {
  const router = Router();
  const { currentUser, requireRole } = deps.auth;
  const staff = requireRole('owner', 'office');

  router.get('/licence-tracker', staff, async (_req, res) => {
    res.json(await listTracker(deps));
  });
  router.get('/learners/:id/licence', requireRole('owner', 'office', 'learner'), async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await getLicence(deps, currentUser(req), id));
  });
  router.post('/learners/:id/licences', staff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.status(201).json(await addLicence(deps, currentUser(req), id, licenceSchema.parse(req.body)));
  });
  router.get('/enrolments/:id/test-cars', staff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { startsAt } = testTimeSchema.parse(req.query);
    res.json(await testCars(deps, id, startsAt));
  });
  router.post('/driving-tests', staff, async (req, res) => {
    res.status(201).json(await bookOrMove(deps, currentUser(req), bookingSchema.parse(req.body)));
  });
  router.post('/driving-tests/:id/move', staff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await bookOrMove(deps, currentUser(req), { ...moveSchema.parse(req.body), testId: id }));
  });
  router.delete('/driving-tests/:id', staff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    await cancelTest(deps, id);
    res.sendStatus(204);
  });
  router.post('/driving-tests/:id/outcome', staff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await recordOutcome(deps, id, outcomeSchema.parse(req.body).outcome));
  });
  router.post('/reviews', requireRole('learner'), async (req, res) => {
    res.status(201).json(await addReview(deps, currentUser(req), reviewSchema.parse(req.body)));
  });

  return router;
}
