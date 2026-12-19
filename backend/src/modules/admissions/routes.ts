import { raw, Router } from 'express';
import type { Admissions } from './service.js';
import { idParams } from '../../lib/validation.js';
import * as schema from './schemas.js';
import * as admissions from './service.js';
import * as enrolments from './enrolments.js';
import * as files from './files.js';

export function admissionsRouter(deps: Admissions): Router {
  const router = Router();
  const { currentUser, requireRole } = deps.auth;
  const office = requireRole('owner', 'office');
  const officeOrSelf = requireRole('owner', 'office', 'learner');

  router.post('/enquiries', office, async (req, res) => {
    const data = schema.enquiry.parse(req.body);
    res.status(201).json(await admissions.createEnquiry(deps, currentUser(req), data));
  });
  router.get('/enquiries', office, async (req, res) => {
    const { status } = schema.enquiryFilter.parse(req.query);
    res.json(await admissions.listEnquiries(deps, status));
  });
  router.patch('/enquiries/:id', office, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { notes } = schema.closeEnquiry.parse(req.body);
    res.json(await admissions.closeEnquiry(deps, id, notes));
  });

  router.get('/learners', requireRole('owner', 'office', 'instructor'), async (req, res) => {
    const { q } = schema.search.parse(req.query);
    res.json(await admissions.searchLearners(deps, q));
  });
  router.get('/learners/:id', officeOrSelf, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await admissions.learnerProfile(deps, currentUser(req), id));
  });
  router.get('/learners/:id/history', office, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await admissions.learnerHistory(deps, currentUser(req), id));
  });
  router.patch('/learners/:id', office, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await admissions.editLearner(deps, id, schema.editLearner.parse(req.body)));
  });

  const fileBody = raw({ type: () => true, limit: files.maxFileSize });
  router.post('/learners/:id/files', officeOrSelf, fileBody, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const file = schema.upload.parse({ ...req.query, filename: req.query.filename ?? req.get('X-Filename') });
    const mime = req.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? '';
    res.status(201).json(await files.uploadFile(deps, currentUser(req), id, file, mime, req.body));
  });
  router.get('/learners/:id/files', officeOrSelf, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await files.listFiles(deps, currentUser(req), id));
  });
  router.get('/files/:id', officeOrSelf, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const file = await files.downloadFile(deps, currentUser(req), id);
    res.set('Cache-Control', 'no-store').attachment(file.filename).type(file.mime_type).send(file.content);
  });

  router.post('/enquiries/:id/enrol', office, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const data = schema.enrol.parse(req.body);
    const result = await enrolments.enrol(deps, currentUser(req), { enquiryId: id }, data);
    res.set('Cache-Control', 'no-store').status(201).json(result);
  });
  router.post('/learners/:id/enrolments', office, async (req, res) => {
    const { id } = idParams.parse(req.params);
    const data = schema.enrol.parse(req.body);
    const result = await enrolments.enrol(deps, currentUser(req), { learnerId: id }, data);
    res.set('Cache-Control', 'no-store').status(201).json(result);
  });
  router.get('/enrolments/:id', officeOrSelf, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await enrolments.getEnrolment(deps, currentUser(req), id));
  });
  router.patch('/enrolments/:id', office, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await enrolments.editEnrolment(deps, id, schema.editEnrolment.parse(req.body)));
  });
  router.post('/enrolments/:id/sign', requireRole('learner'), async (req, res) => {
    const { id } = idParams.parse(req.params);
    const { signaturePng } = schema.signature.parse(req.body);
    res.json(await files.sign(deps, currentUser(req), id, signaturePng));
  });

  return router;
}
