import { existsSync } from 'node:fs';
import express, { type Request, type RequestHandler, type Router } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import type { Pool, PoolClient } from 'pg';
import { config } from './config.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';
import { lookupsRouter } from './modules/lookups/routes.js';
import { admissionsRouter } from './modules/admissions/routes.js';
import { trainingRouter } from './modules/training/routes.js';
import { notificationsRouter } from './modules/notifications/routes.js';
import { licensingRouter } from './modules/licensing/routes.js';

export type Role = 'office' | 'owner' | 'instructor' | 'learner' | 'parent';
export interface AuthUser {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  learnerId: number | null;
  instructorId: number | null;
}

export interface Reservations {
  rankTestCars(client: PoolClient, input: {
    learnerId: number; vehicleType: 'car' | 'scooter'; startsAt: Date; endsAt: Date; excludeTestId?: number;
  }): Promise<{ vehicleId: number; label: string; practiceMinutes: number; free: boolean }[]>;
  replaceTestReservations(client: PoolClient, input: {
    testId: number; learnerId: number; vehicleId: number | null; startsAt: Date; endsAt: Date;
  }): Promise<void>;
}

// Interfaces consumed by the core routers. Each implementation stays in its own module.
export interface Core {
  db: {
    pool: Pool;
    withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T>;
  };
  auth: {
    authenticate: RequestHandler;
    currentUser(req: Request): AuthUser;
    requireRole(...roles: Role[]): RequestHandler;
  };
  password: {
    hashPassword(password: string): Promise<string>;
    temporaryPassword(): string;
  };
  records: {
    lessonCounts(client: Pool | PoolClient, enrolmentId: number):
      Promise<{ entitled: number; counted: number; left: number; bookable: number }>;
    learnerHistory(client: Pool | PoolClient, learnerId: number): Promise<{ at: Date; type: string; text: string }[]>;
  };
  invoice: {
    createEnrolmentInvoice(client: PoolClient, input: {
      learnerId: number; enrolmentId: number; courseId: number; lessonsPurchased: number;
      governmentFees: { description: string; amountPaise: number }[]; createdBy: number; now: Date;
    }): Promise<{ id: number; invoiceNo: string; totalPaise: number }>;
  };
  reservations: Reservations;
}

// A missing lane can be developed independently. An error inside a present module
// must still fail startup. Never serve a protected router without authentication.
export async function loadModule<T>(path: string, names: (keyof T)[]): Promise<T | undefined> {
  const file = new URL(path + (import.meta.url.endsWith('.ts') ? '.ts' : '.js'), import.meta.url);
  if (!existsSync(file)) {
    if (config.isProduction) throw new Error('Missing required module: ' + path);
    return undefined;
  }
  const loaded = await import(file.href);
  for (const name of names) {
    if (!loaded[name]) throw new Error(path + ' must export ' + String(name));
  }
  return loaded;
}

export const db = await loadModule<Core['db']>('./db/pool', ['pool', 'withTransaction']);
const auth = await loadModule<Core['auth']>('./middleware/auth', ['authenticate', 'requireRole', 'currentUser']);
const login = await loadModule<{ authRouter: Router }>('./modules/auth/routes', ['authRouter']);

export const app = express();
app.use(helmet());
app.use(cors({ origin: config.frontendUrls }));
const json = express.json({ limit: '1mb' });
const signatureJson = express.json({ limit: '3mb' }); // Base64 representation of up to 2 MB.
app.use((req, res, next) => {
  if (req.method === 'POST' && /^\/api\/learners\/[^/]+\/files\/?$/i.test(req.path)) return next();
  if (req.method === 'POST' && /^\/api\/enrolments\/[^/]+\/sign\/?$/i.test(req.path)) return signatureJson(req, res, next);
  json(req, res, next);
});
app.get('/health', (_req, res) => res.json({ status: 'ok' }));

if (login) app.use('/api', login.authRouter);
if (auth) {
  app.use('/api', auth.authenticate);
  if (db) {
    app.use('/api', lookupsRouter({ db, auth }));
    app.use('/api', notificationsRouter({ db, auth }));
    const records = await loadModule<Core['records']>('./db/records', ['lessonCounts', 'learnerHistory']);
    const invoice = await loadModule<Core['invoice']>('./modules/finance/invoice', ['createEnrolmentInvoice']);
    const password = await loadModule<Core['password']>('./lib/password', ['hashPassword', 'temporaryPassword']);
    if (records && invoice && password) {
      app.use('/api', admissionsRouter({ db, auth, records, invoice, password }));
    }
    if (records) app.use('/api', trainingRouter({ db, auth, records }));
    const reservations = await loadModule<Reservations>('./modules/scheduling/reservations',
      ['rankTestCars', 'replaceTestReservations']);
    if (reservations) app.use('/api', licensingRouter({ db, auth, reservations }));
  }
  for (const name of ['scheduling', 'fleet', 'finance', 'reports']) {
    const key = name + 'Router';
    const routes = await loadModule<Record<string, Router>>('./modules/' + name + '/routes', [key]);
    if (routes) app.use('/api', routes[key]);
  }
}
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
