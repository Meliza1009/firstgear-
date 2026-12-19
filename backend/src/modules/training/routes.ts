import { Router } from 'express';
import { idParams } from '../../lib/validation.js';
import { attemptBody, attemptsQuery, completionBody, readinessQuery, sessionBody } from './schemas.js';
import * as training from './service.js';

export function trainingRouter(deps: training.TrainingDeps): Router {
  const router = Router();
  const { currentUser, requireRole } = deps.auth;
  const teachingStaff = requireRole('owner', 'office', 'instructor');
  const learner = requireRole('learner');

  router.post('/lessons/:id/complete', teachingStaff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await training.completeLesson(deps, currentUser(req), id, completionBody.parse(req.body)));
  });

  router.post('/lessons/:id/no-show', teachingStaff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.json(await training.markNoShow(deps, currentUser(req), id));
  });

  router.get('/learners/:id/progress', requireRole('owner', 'office', 'instructor', 'learner', 'parent'),
    async (req, res) => {
      const { id } = idParams.parse(req.params);
      res.json(await training.progress(deps, currentUser(req), id));
    });

  router.post('/enrolments/:id/sessions', teachingStaff, async (req, res) => {
    const { id } = idParams.parse(req.params);
    res.status(201).json(await training.recordSession(deps, currentUser(req), id, sessionBody.parse(req.body)));
  });

  router.get('/parent/learners', requireRole('parent'), async (req, res) => {
    res.json(await training.linkedLearners(deps, currentUser(req)));
  });

  router.get('/quiz/questions', learner, async (_req, res) => {
    res.json(await training.questions(deps));
  });

  router.post('/quiz-attempts', learner, async (req, res) => {
    res.status(201).json(await training.submitAttempt(deps, currentUser(req), attemptBody.parse(req.body)));
  });

  router.get('/quiz-attempts', requireRole('learner', 'office', 'owner'), async (req, res) => {
    const { learnerId } = attemptsQuery.parse(req.query);
    res.json(await training.attempts(deps, currentUser(req), learnerId));
  });

  router.get('/readiness', requireRole('office', 'owner'), async (req, res) => {
    res.json(await training.readiness(deps, readinessQuery.parse(req.query)));
  });

  return router;
}
