import { Router } from 'express';
import { currentUser, requireRole, STAFF } from '../../middleware/auth.js';
import * as calendar from './calendar.js';
import { deleteAbsence, reportAbsence } from './disruptions.js';
import * as schema from './schemas.js';
import * as service from './service.js';

export const schedulingRouter = Router();
const staff = requireRole(...STAFF);
const bookers = requireRole(...STAFF, 'learner');

schedulingRouter.get('/availability', bookers, async (req, res) => {
  res.json(await service.availability(currentUser(req), schema.availabilityQuery.parse(req.query)));
});

schedulingRouter.post('/lessons', bookers, async (req, res) => {
  res.status(201).json(await service.bookLesson(currentUser(req), schema.booking.parse(req.body)));
});

schedulingRouter.post('/lessons/:id/move', bookers, async (req, res) => {
  const { id } = schema.byId.parse(req.params);
  res.json(await service.moveLesson(currentUser(req), id, schema.move.parse(req.body).startsAt));
});

schedulingRouter.post('/lessons/:id/cancel', bookers, async (req, res) => {
  res.json(await service.cancelLesson(currentUser(req), schema.byId.parse(req.params).id));
});

schedulingRouter.post('/enquiries/:id/trial', staff, async (req, res) => {
  const { id } = schema.byId.parse(req.params);
  res.status(201).json(await service.bookTrial(currentUser(req), id, schema.trial.parse(req.body)));
});

schedulingRouter.get('/calendar', staff, async (req, res) => {
  res.json(await calendar.calendar(schema.calendarQuery.parse(req.query).date));
});

schedulingRouter.get('/lessons', requireRole(...STAFF, 'learner', 'instructor'), async (req, res) => {
  res.json(await calendar.lessons(currentUser(req), schema.listQuery.parse(req.query)));
});

schedulingRouter.post('/instructors/:id/absences', staff, async (req, res) => {
  const { id } = schema.byId.parse(req.params);
  res.status(201).json(await reportAbsence(currentUser(req), id, schema.absence.parse(req.body)));
});

schedulingRouter.delete('/instructors/:id/absences/:absenceId', staff, async (req, res) => {
  const { id, absenceId } = schema.absenceIds.parse(req.params);
  await deleteAbsence(id, absenceId);
  res.sendStatus(204);
});

schedulingRouter.get('/reschedule-queue', staff, async (_req, res) => {
  res.json(await calendar.rescheduleQueue());
});
