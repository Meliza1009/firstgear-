import { Router } from 'express';
import { authenticate, currentUser, requireRole, STAFF } from '../../middleware/auth.js';
import { idParams } from '../../lib/validation.js';
import * as schema from './schemas.js';
import * as auth from './service.js';

export const authRouter = Router();

authRouter.post('/auth/login', async (req, res) => {
  const { email, password } = schema.credentials.parse(req.body);
  res.set('Cache-Control', 'no-store').json(await auth.login(email, password));
});

authRouter.get('/auth/me', authenticate, (req, res) => {
  res.set('Cache-Control', 'no-store').json(auth.publicUser(currentUser(req)));
});

authRouter.post('/auth/change-password', authenticate, async (req, res) => {
  const { currentPassword, newPassword } = schema.changePassword.parse(req.body);
  await auth.changePassword(currentUser(req), currentPassword, newPassword);
  res.sendStatus(204);
});

authRouter.post('/users/:id/temporary-password', authenticate, requireRole(...STAFF), async (req, res) => {
  const { id } = idParams.parse(req.params);
  res.set('Cache-Control', 'no-store').json(await auth.resetPassword(currentUser(req), id));
});
