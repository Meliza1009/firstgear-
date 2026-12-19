import { Router } from 'express';
import { authenticate, currentUser } from '../../middleware/auth.js';
import { credentials } from './schemas.js';
import { login, publicUser } from './service.js';

export const authRouter = Router();

authRouter.post('/auth/login', async (req, res) => {
  const { email, password } = credentials.parse(req.body);
  res.json(await login(email, password));
});

authRouter.get('/auth/me', authenticate, (req, res) => {
  res.json(publicUser(currentUser(req)));
});
