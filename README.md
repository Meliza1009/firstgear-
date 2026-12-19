# FirstGear

Driving school management in Pune, from first enquiry to the driving test. React 19 and Express 5 share one PostgreSQL 18 database. Use Node 22.12 or later in the 22.x line.

## Run locally

Run commands from the repository root. Copy `.env.example` to `.env` once. Set a private `JWT_SECRET`, a separate `DEMO_PASSWORD` and your database URLs. Keep credentials and uploaded files out of logs and Git.

```sh
npm ci --prefix backend
npm ci --prefix frontend
```

For the integrated app, provision separate local databases named `firstgear` and `firstgear_test`. After the database scripts and migrations merge, run the following against the development database.

```sh
npm run migrate --prefix backend
npm run seed --prefix backend
```

Start each server in its own terminal. The development API can also serve health before the database module is available.

```sh
npm run dev --prefix backend
npm run dev --prefix frontend
```

Check [API health](http://localhost:4000/health) for `{"status":"ok"}`. Open [the site](http://localhost:5173). The local API base URL is `http://localhost:4000/api`. Use `frontend/.env.local` for a Vite override. API CORS allows the origin in `FRONTEND_URL`.

## Branch integration

The [core contracts](backend/src/app.ts) define the proposed interfaces for unmerged exports. Missing modules leave their routes unmounted in development. Production startup fails if a required module or export is missing. There are no substitute accounts, bookings or invoices in the application.

| Owner | Required exports and behavior |
| --- | --- |
| Database | `src/db/pool.ts` exports `pool` and `withTransaction(fn)`. A transaction supplies one pg client and rolls back on throw. Read DATE as YYYY-MM-DD, BIGINT as number and TIMESTAMPTZ as Date. Use the [shared database configuration](backend/src/config.ts). |
| Database | `src/db/records.ts` exports `lessonCounts(client, enrolmentId)` and `learnerHistory(client, learnerId)`. Accept a pool or client. Return counts with `entitled, counted, left, bookable` and newest-first history with `at, type, text`. |
| Database | `src/modules/finance/invoice.ts` exports `createEnrolmentInvoice(client, input)`. The input has `learnerId, enrolmentId, courseId, lessonsPurchased, governmentFees, createdBy, now`. Write the bill on that client and return `id, invoiceNo, totalPaise`. The 18% inclusive tax rate is a **sample**. Government fees are separate. Supply migrations, seeds and `reportsRouter`. |
| Operations | `src/middleware/auth.ts` exports `authenticate, requireRole, currentUser`. Re-read the active user. `src/lib/password.ts` exports `hashPassword(password)` and `temporaryPassword()`. Mount login and protected account routes in `authRouter`. |
| Operations | Export `schedulingRouter` including the single trial endpoint, `fleetRouter` and `financeRouter`. Deny parents access to bills. Each router lives in `src/modules/<name>/routes.ts`, uses full paths without the API prefix and is mounted once. |
| Operations | `src/modules/scheduling/reservations.ts` exports `rankTestCars(client, {learnerId, vehicleType, startsAt, endsAt, excludeTestId?})` with `vehicleId, label, practiceMinutes, free` and `replaceTestReservations(client, {testId, learnerId, vehicleId, startsAt, endsAt})`. Count completed practice minutes. Ignore the moving test's own hold. Apply the shared availability rules and propagate exclusion errors. A course without a school car passes a null vehicle ID. |
| Operations | Only `server.ts` starts `src/modules/notifications/jobs.ts` via `startReminderWorker()`, which returns a stop function. Call [notify](backend/src/lib/notify.ts) as `notify(client, {userId, kind, title, body, link?, dedupeKey?})` within the caller's transaction. |
| Operations | Provide test setup and `backend/tests/helpers.ts` with `api(), resetDatabase(), closeDatabase(), createUser(role)`. Return a user ID, email and bearer header value in `auth`. Use an empty migrated schema on reset. |
| Frontend | Supply the login, office, learner, parent, instructor and report pages. Review the payload examples below, including the destination links `/learner/licence` and `/learner/review?enrolmentId=9`. |

## Frontend handoff

Prefix paths below with `/api`. Send `Authorization: Bearer <token>` after login. Dates are Pune calendar days. Timestamps include an offset. Money is integer paise. These are abbreviated examples with fictional data.

| Screen | Request | Example response |
| --- | --- | --- |
| Course selection | `GET /courses` | `[{"id":3,"name":"Car + Licence","pricePaise":1050000,"lessonsIncluded":20,"lessonMinutes":45,"includesPickup":true}]` |
| Settings | `GET /settings` | `{"quiz_ready_percent":80,"test_block_minutes":120}` |
| Skills | `GET /skills?vehicleType=car` | `[{"id":2,"vehicleType":"car","name":"Parking","sortOrder":2}]` |
| Instructor list | `GET /instructors` | `[{"id":3,"fullName":"Demo Instructor","isWoman":true,"worksMorning":true,"worksEvening":false,"absentNow":false}]` Only owners get `hourlyRatePaise`. |
| Enquiry | `POST /enquiries` | `{"id":8,"status":"open","learnerId":12,"learner":{"id":12,"learnerCode":"FG-00012","fullName":"Demo Learner"}}` |
| Search and history | `GET /learners?q=FG-00012` | `[{"id":12,"learnerCode":"FG-00012","fullName":"Demo Learner","phone":"0000000012"}]` Only office and owner may open `/learners/12/history`. |
| Enrol | `POST /enquiries/8/enrol` | `{"enrolment":{"id":9,"learnerId":12},"invoice":{"id":13,"invoiceNo":"INV-000013","totalPaise":1050000},"learnerLogin":{"email":"learner@example.test","temporaryPassword":"<shown once>"}}` |
| Documents | `POST /learners/12/files?kind=id_proof&filename=proof.pdf` | `{"id":6,"kind":"id_proof","filename":"proof.pdf","sizeBytes":1420}` Send raw JPEG, PNG or PDF up to 2 MB. The query filename takes precedence over the brief's `X-Filename` header. |
| Signature | `GET /enrolments/9` then `POST /enrolments/9/sign` | Display the saved `formText` unchanged. Initially `signedAt` is null. Submit base64 `signaturePng` once. The response is `{"signedAt":"2026-12-21T07:00:00+05:30"}`. |
| Attendance | `POST /enrolments/9/sessions` | `{"id":2,"enrolmentId":9,"kind":"simulator","attendedOn":"2026-12-21"}` |
| Lesson and progress | `GET /learners/12/progress` | `{"lessons":{"entitled":20,"counted":11,"left":9},"skills":[{"skillId":2,"name":"Parking","latestRating":1,"ratedOn":"2026-12-21","timesPractised":3}],"notes":[]}` An unpractised skill has a null rating. |
| Parent | `GET /parent/learners` | `[{"id":12,"fullName":"Demo Learner","learnerCode":"FG-00012"}]` Open only linked progress. |
| Quiz | `POST /quiz-attempts` | `{"score":8,"total":10,"results":[{"questionId":2,"chosen":1,"correctOption":1}]}` The question list omits answers. |
| Readiness | `GET /readiness?from=2026-12-21&to=2026-12-27` | `[{"learner":{"id":12},"llTestOn":"2026-12-22","attempts":1,"latestPercent":80,"status":"ready"}]` Other states are `not_ready` and `not_assessed`. |
| Licence | `GET /learners/12/licence` | `{"enrolmentId":9,"stage":"Eligible for test","earliestTestOn":"2026-12-21","expiresOn":"2027-05-21","flags":[],"test":null}` |
| Test booking | `POST /driving-tests` | `{"id":41,"enrolmentId":9,"vehicleId":4,"attemptNo":1,"outcome":"scheduled","startsAt":"2026-12-21T07:00:00+05:30","endsAt":"2026-12-21T09:00:00+05:30"}` |
| Outcome | `POST /driving-tests/41/outcome` | `{"test":{"id":41,"outcome":"failed"},"next":{"earliestRetestOn":"2026-12-22","licenceExpiresOn":"2027-05-21"}}` A pass returns `next: null` and permits one review. |
| Inbox | `GET /notifications` | `{"unread":1,"items":[{"id":8,"kind":"test_booked","readAt":null}]}` The count covers the whole inbox. The list shows up to 50. |

Display credentials only at creation. `parentLogin` has the same fields and appears only when a new parent is created. A returning learner has `learnerLogin: null`. The form is a snapshot of learner name and code, course, lesson count, vehicle and duration. The tracker selects the newest active qualifying enrolment per learner, then the most recent completed one.

Map validation errors to fields using `details[].path`. For a 409, use the error code and the accompanying details. Never display another learner's details as the cause of a conflict.

```json
{"error":"Check the highlighted fields.","code":"VALIDATION_ERROR","details":[{"path":"learner.phone","message":"Enter a phone number."}]}
```

```json
{"error":"That car is unavailable. Choose another car or time.","code":"VEHICLE_UNAVAILABLE","details":{"alternatives":[{"vehicleId":4,"label":"Car 4","practiceMinutes":65,"free":false},{"vehicleId":3,"label":"Car 3","practiceMinutes":45,"free":true}]}}
```

## Verification

```sh
npm run lint --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
```

Use a disposable local `firstgear_test` in `TEST_DATABASE_URL`. The shared helper resets that database before each API case. Keep the development and demonstration databases separate. The integration suites skip when the test URL, pool or shared helpers are missing. Trial and report checks also require their routers. After merging, rerun all four commands and check the skip count.

### Checkpoint results on the core branch

| Check | Evidence and remaining work |
| --- | --- |
| Foundation | Backend type check, both builds, health, CORS and U5 passed on Node 22.20.0. The local frontend returned HTML for the root and `/office/enquiries`. Both display the placeholder. Login and booking returned 404 without the other modules. |
| Admissions | Isolated PostgreSQL checks exercised enquiries, name/phone/code search, rollback on duplicate email, one enrolment, file replacement, byte download, size and type limits, access and signing. A2 still needs a real trial and bill. A3 and A4 still need signed-in runs. |
| Training and notices | U7 passed. Isolated checks exercised A10 and A11 rules, simulator limits, read ownership, deduplication and the latest 50 notices. The full runs require real users and lesson counts. |
| Licences | Isolated checks covered generated day 29/30 boundaries, expiry, moves, a simulated reservation conflict, separate failed and passed attempts, notices and reviews. A12–A14 still require the merged reservation code and the first-try report. |
| Integrated run | 19 automated checks passed and 14 were skipped. No merged end-to-end rehearsal or Render M5 result yet. |

Two isolated runs each exercised 86 HTTP requests and four uploads with Supertest against PostgreSQL 18.7. The disposable database used the five reference SQL blocks from [the database roadmap](docs/roadmap/DATABASE.md). Test inputs stood in for authentication, password generation, invoice creation, record helpers and vehicle reservations. These exercises did not verify login, invoice maths, actual availability, double booking across users or the owner report. Merged migrations take precedence.

In a separate two-connection check, simultaneous submissions for the same enquiry, signature, last simulator place, lesson, test booking, test outcome and review each returned one success and one 409. Repeat the real two-learner Car 4 race once scheduling merges.

## Deployment and rehearsal

1. Use [the Render blueprint](render.yaml) from the repository root after merging the database, API and site. Keep the database and services in the same region. Set `DEMO_PASSWORD` privately. Migrate before startup and seed only an empty database. Leave SMTP unset for in-app reminders.
2. Confirm both assigned URLs. The API's `FRONTEND_URL` must match the static origin. The site's `VITE_API_URL` must be the API origin with `/api`. Rebuild after a URL change.
3. Check health, load `/office/enquiries` directly, sign in, book a lesson and inspect the migration log after restarting. For M5 stop polling, wait 15 idle minutes and time the first request. Repeat the four checks and record the result.
4. Coordinate a disposable demo reseed with the database owner. Use the [demo clock instructions](docs/roadmap/00_START_HERE.md) and restart the API to read the new offset. Do not reset a live database.
5. Time two complete local rehearsals. Enrol and sign, compete for a slot, handle a breakdown, complete a lesson, check parent progress, record the test result, settle the bill and verify the report. Keep a local seeded copy ready. WhatsApp enquiries, payments and RTO results are manual.

## Who builds what

Each person builds and commits their own lane.

| Lane | Roadmap |
|---|---|
| Frontend | [docs/roadmap/FRONTEND.md](docs/roadmap/FRONTEND.md) |
| Backend 1: foundation, admissions, training, licensing | [docs/roadmap/BACKEND_1.md](docs/roadmap/BACKEND_1.md) |
| Backend 2: sign-in, scheduling, fleet, money | [docs/roadmap/BACKEND_2.md](docs/roadmap/BACKEND_2.md) |
| Database, seeds, reports | [docs/roadmap/DATABASE.md](docs/roadmap/DATABASE.md) |

Everyone reads [docs/roadmap/00_START_HERE.md](docs/roadmap/00_START_HERE.md) first. AI agents read [AGENTS.md](AGENTS.md).
