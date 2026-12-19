import { Router } from 'express';
import type { Core } from '../../app.js';
import { idParams } from '../../lib/validation.js';
import { listNotifications, markAllRead, markRead } from './service.js';

export function notificationsRouter({ auth, db: { pool } }: Pick<Core, 'auth' | 'db'>) {
  const router = Router();
  router.get('/notifications', async (req, res) => {
    res.json(await listNotifications(pool, auth.currentUser(req).id));
  });
  router.post('/notifications/:id/read', async (req, res) => {
    await markRead(pool, auth.currentUser(req).id, idParams.parse(req.params).id);
    res.sendStatus(204);
  });
  router.post('/notifications/read-all', async (req, res) => {
    await markAllRead(pool, auth.currentUser(req).id);
    res.sendStatus(204);
  });
  return router;
}
