# AGENTS.md — FirstGear

Instructions for AI coding agents working in this repository.

FirstGear is a driving school management system built in a 24-hour hackathon by four people, each with their own lane. One React app, one Express API, one PostgreSQL database.

## Before you write anything

1. Find out which lane the person you are working for owns: **FE**, **BE1**, **BE2** or **DB**. If they have not said, ask.
2. Read `docs/roadmap/00_START_HERE.md`, then that lane's file: `FRONTEND.md`, `BACKEND_1.md`, `BACKEND_2.md` or `DATABASE.md`.
3. Build the next unfinished step in that file. Nothing else.

## Lanes: the rule that matters most

Each person is judged on their own commits. So an agent works only inside its person's lane.

| Lane | Owns |
|---|---|
| FE | `frontend/`, except the screens listed for BE2 and DB |
| BE1 | `backend/src/app.ts`, `server.ts`, `config.ts`, `clock.ts`, `lib/errors.ts`, `lib/time.ts`, `lib/validation.ts`, `lib/notify.ts`, `middleware/error.ts`, `modules/lookups`, `modules/admissions`, `modules/training`, `modules/licensing`, `modules/notifications` (API), `backend/tests/helpers.ts`, `backend/tests/setup.ts`, `render.yaml` |
| BE2 | `backend/src/lib/jwt.ts`, `lib/password.ts`, `lib/mailer.ts`, `middleware/auth.ts`, `modules/auth`, `modules/scheduling`, `modules/fleet`, `modules/finance`, `modules/notifications/jobs.ts`, `frontend/src/pages/office/Fleet*` |
| DB | `database/migrations/`, `backend/src/db/`, `backend/src/lib/money.ts`, `modules/finance/invoice.ts`, `modules/reports`, `frontend/src/pages/owner/*`, `frontend/src/pages/AccountPage.tsx` |

Each lane also owns the tests for its own code under `backend/tests/`.

- Create and edit files only in your person's lane.
- Do not write, fix, refactor, rename or reformat a file in another lane, even when a bug there blocks you. Stop, and tell your person the file, the problem and the fix you would suggest. The owner makes the change and commits it.
- Do not do another lane's steps "to save time".
- Shared files change only after the team agrees: both `package.json` and `package-lock.json` files, `tsconfig*.json`, `vite.config.ts`, `vitest.config.ts`, `.env.example`, `.gitignore`, this file, and `docs/roadmap/`.

## Scope

Build what the roadmap lists and only that. Do not add features, routes, tables, columns, settings or screens that are not in it, however useful they look. `00_START_HERE.md` has a list headed "Deliberately not built": leave those out. If the roadmap is unclear or seems wrong, ask the person; do not guess.

## Stack, fixed

Node 22. PostgreSQL 18.

- Backend: Express 5.3.0, pg 8.23.1, Zod 4.6.7, jsonwebtoken 9.0.3, bcryptjs 3.0.3, Helmet 8.3.0, cors 2.8.6, Nodemailer 10.3.1. TypeScript 6.0.3, tsx, Vitest 5.0.5, Supertest 7.3.1.
- Frontend: React 19.3.1, React Router (`react-router-dom` 7.18.5), React Hook Form 7.91.0, Axios 1.21.0, Recharts 3.10.1, `@phosphor-icons/react` 2.1.10, Tailwind CSS 4.3.3, Vite 8.3.5. TypeScript 7.0.2.

Do not add, remove or upgrade a package. No CDN scripts, no outside APIs or services, no ORM, no other database. If something seems to need a new package, write it by hand or ask.

**Install with `npm ci`. Never run a bare `npm install`, and never delete a `package-lock.json`.** npm 10.9.9 crashes when it has to resolve the dependency tree from nothing (`Cannot read properties of null (reading 'edgesOut')`). The lockfiles are what make installing work.

## Commands

Run from the repository root.

| What | Command |
|---|---|
| Install | `npm ci --prefix backend` and `npm ci --prefix frontend` |
| API in watch mode | `npm run dev --prefix backend` |
| Apply migrations | `npm run migrate --prefix backend` |
| Seed | `npm run seed --prefix backend` |
| Backend type check | `npm run lint --prefix backend` |
| Backend tests | `npm test --prefix backend` |
| Backend build | `npm run build --prefix backend` |
| Frontend dev server | `npm run dev --prefix frontend` |
| Frontend type check and build | `npm run build --prefix frontend` |

The backend scripts point at files the lanes create (`src/server.ts`, `src/db/migrate.ts`, `src/db/seed.ts`). They fail until those exist.

Before every commit: backend lanes run the type check and the tests; anyone touching `frontend/` runs the frontend build.

## Rules for all code

- **API.** Everything under `/api`; health check at `/health`. Errors are `{ "error": "sentence for a person", "code": "MACHINE_CODE", "details": … }`. 400 bad input, 401 not signed in, 403 not allowed, 404 not found, 409 the state does not allow it. Routes, inputs and outputs are in the roadmap files; build them as written.
- **Validation.** Zod on the server for body, params and query. A failure returns 400 with `details: [{ path, message }]`. The frontend has no Zod: forms use React Hook Form's own rules and show the server's messages on the fields.
- **Sign-in.** `Authorization: Bearer <token>`. The user row is re-read on every request. Permission is checked three times: `authenticate`, `requireRole(...)`, then an ownership check in the service.
- **Time.** Call `clock.now()` and pass the value into SQL. No `new Date()`, `Date.now()` or SQL `now()` for business times. Pune time is UTC+05:30 all year. In SQL use `AT TIME ZONE 'Asia/Kolkata'`; never rely on the session time zone.
- **Money.** Whole paise as integers, in the database and in JSON (`amountPaise`). Format only on screen.
- **SQL.** Parameterised queries only. No ORM. Use `withTransaction` and lock rows in this order: enquiry, enrolment, lesson, invoice, instructor, vehicle.
- **No double booking.** The exclusion constraints on `reservations` have the last word. Error `23P01` means the slot was taken: roll back and offer other times. Never work around the constraint.
- **Schema.** Only the DB lane changes it, and only with a new numbered file in `database/migrations/`. Never edit a migration that has been applied.
- **Files.** One file per request as the raw body. Type and 2 MB limit checked on the server. Stored in PostgreSQL. The file name travels in the query string, not in a header.
- **Secrets.** Never commit `.env`. Never log passwords, tokens or file contents. All demo people, phone numbers and plates are invented.
- **Backend style.** ES modules with `.js` on relative imports. `routes.ts` holds HTTP, Zod and permissions; `service.ts` holds rules and SQL; a service never reads `req`. Express 5 passes a thrown error from an async handler to the error handler, so throw `HttpError`.
- **Frontend style.** Tailwind classes. Screens call typed functions in `src/api/`, never Axios directly. Icons always have a text label. Use `import type` for types; no enums or constructor parameter properties (the compiler flags forbid them). Instructor, learner and parent screens are built for a phone first and must work at 360 px wide.
- **Tests.** Vitest and Supertest. Tier 1 tests (listed in `00_START_HERE.md`) are written with the feature. The test helper refuses to reset a database whose URL does not contain `test`.

## Git

- Work on the lane's branch (`fe/…`, `be1/…`, `be2/…`, `db/…`). Small commits with plain messages.
- Commit under the identity already configured on the machine. Do not change git config.
- **Only the person you are working for appears on a commit. Never add anyone or anything else.** No `Co-authored-by` line, no "Generated with" line, no tool, bot or AI name as author, committer or co-author, and none in commit messages or pull request text. If your tool adds such a line by default, remove it before you commit. Check with `git log -1 --format=%B` before every push.
- No force push. No rewriting history. Do not push to `main` unless your person tells you to.
- Never commit `node_modules`, `dist` or `.env`.
- Pull `main` before starting a step.

## When you are blocked

- By another lane's code or a missing piece: stop and report it to your person. Do not build the missing piece yourself.
- By an endpoint that answers 501 `NOT_IMPLEMENTED`: it is declared but not built yet. Frontend code uses sample data in the documented shape until it is merged.
