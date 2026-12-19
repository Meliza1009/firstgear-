import { raw, Router, type Request } from 'express';
import { HttpError } from '../../lib/errors.js';
import { currentUser, requireRole, STAFF } from '../../middleware/auth.js';
import { deleteGarage, reportBreakdown, reportGarage, restoreVehicle } from '../scheduling/disruptions.js';
import * as schema from './schemas.js';
import * as fleet from './service.js';

export const fleetRouter = Router();
const staff = requireRole(...STAFF);
const fleetUsers = requireRole(...STAFF, 'instructor');
const id = (req: Request) => schema.byId.parse(req.params).id;

fleetRouter.get('/vehicles', fleetUsers, async (_req, res) => {
  res.json(await fleet.listVehicles());
});

fleetRouter.post('/vehicles', staff, async (req, res) => {
  res.status(201).json(await fleet.createVehicle(schema.vehicle.parse(req.body)));
});

fleetRouter.patch('/vehicles/:id', staff, async (req, res) => {
  res.json(await fleet.updateVehicle(id(req), schema.vehicleChange.parse(req.body)));
});

fleetRouter.get('/vehicles/:id', staff, async (req, res) => {
  res.json(await fleet.vehicleDetails(id(req)));
});

fleetRouter.post('/vehicles/:id/papers', staff, async (req, res) => {
  res.status(201).json(await fleet.addPaper(id(req), schema.paper.parse(req.body)));
});

const parseFile = raw({ type: () => true, limit: 2 * 1024 * 1024 });
fleetRouter.post('/vehicle-papers/:id/file', staff, (req, res, next) => {
  parseFile(req, res, error => next(error?.status === 413
    ? new HttpError(413, 'FILE_TOO_LARGE', 'Choose a file up to 2 MB.') : error));
}, async (req, res) => {
  const { filename } = schema.upload.parse(req.query);
  const type = req.get('content-type')?.split(';')[0].trim().toLowerCase();
  res.status(201).json(await fleet.uploadPaper(id(req), filename, type, req.body, currentUser(req).id));
});

fleetRouter.post('/vehicles/:id/services', staff, async (req, res) => {
  res.status(201).json(await fleet.addService(id(req), schema.service.parse(req.body), currentUser(req).id));
});

fleetRouter.post('/vehicles/:id/fuel', staff, async (req, res) => {
  res.status(201).json(await fleet.addFuel(id(req), schema.fuel.parse(req.body), currentUser(req).id));
});

fleetRouter.post('/vehicles/:id/breakdowns', fleetUsers, async (req, res) => {
  res.status(201).json(await reportBreakdown(currentUser(req), id(req), schema.breakdown.parse(req.body ?? {})));
});

fleetRouter.post('/vehicles/:id/garage', staff, async (req, res) => {
  res.status(201).json(await reportGarage(currentUser(req), id(req), schema.garage.parse(req.body)));
});

fleetRouter.delete('/vehicle-unavailability/:id', staff, async (req, res) => {
  await deleteGarage(id(req));
  res.sendStatus(204);
});

fleetRouter.post('/vehicles/:id/restore', staff, async (req, res) => {
  res.json(await restoreVehicle(id(req)));
});

fleetRouter.post('/fines', staff, async (req, res) => {
  res.status(201).json(await fleet.recordFine(schema.fine.parse(req.body), currentUser(req).id));
});

fleetRouter.patch('/fines/:id', staff, async (req, res) => {
  res.json(await fleet.assignFine(id(req), schema.assignment.parse(req.body)));
});

fleetRouter.get('/fines', staff, async (_req, res) => {
  res.json(await fleet.listFines());
});
