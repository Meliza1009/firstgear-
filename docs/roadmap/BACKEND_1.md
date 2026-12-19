# Roadmap — BE1 (backend: foundation, admissions, training, licensing)

Give this file and `AGENTS.md` to your AI agent. Work the steps in order. Each module has `routes.ts` (HTTP, Zod, permissions), `service.ts` (rules and SQL) and `schemas.ts`.

> Section numbers such as 8.2 or 9.3 are the same in every roadmap file, so "see 9.3" always means the same text.
> `CSn` marks a common-sense rule; the list is in `00_START_HERE.md`. Roles: Ow owner, Of office, In instructor, Le learner, Pa parent.

## Steps

| Step | Hours | Build | Needs from others | Done when |
|---|---|---|---|---|
| BE1-1 | 0–2 | Foundation, exactly as named in "Pieces every lane relies on" (`00_START_HERE.md`): `app.ts`, `server.ts` (reads the clock offset from settings, listens, shuts down cleanly), `config.ts`, `clock.ts`, `lib/errors.ts`, `lib/time.ts`, `lib/validation.ts`, `lib/notify.ts`, `middleware/error.ts`. Tests: `tests/setup.ts` (sets `NODE_ENV=test`, points `DATABASE_URL` at `TEST_DATABASE_URL`) and add it to `setupFiles` in `vitest.config.ts`; `tests/helpers.ts`; a `/health` test; unit test U5. Register every lane's router in `app.ts`; ask BE2 and DB to export empty routers first. | DB-2 (`pool`) | `npm run lint`, `npm test`, `npm run build` pass; `/health` answers (CP1) |
| BE1-2 | 2–3 | `render.yaml` (text in 11.6 below) and the first deploy: database, API, static site | BE2-1, DB-3, DB-4 | `/health` answers on Render and the deployed login works |
| BE1-3 | 2–3 | Lookups: `GET /courses`, `GET /settings`, `GET /skills` | DB-4 | The four courses come back with their prices |
| BE1-4 | 3–4 | Enquiries: create (with the learner record), list (overdue follow-ups first), edit follow-up date, close | — | Test A2, first half, by hand or written |
| BE1-5 | 4–5 | Learners: search by name, phone or code; profile; history; edit | DB-7 | All three searches find the learner |
| BE1-6 | 5–6 | Files in PostgreSQL: upload (raw body, type and 2 MB limit checked, file name from the query string), list, download | — | Upload then download gives the same bytes |
| BE1-7 | 6–7.5 | Enrol from an enquiry or for an existing learner: same learner row, date of birth required, learner and parent logins with temporary passwords, the bill. Signature. | DB-5 (invoice lines), BE2-1 | Enrolling the same enquiry twice gives 409 and one enrolment (CP2) |
| BE1-8 | 7.5–9.5 | Complete a lesson, "did not come", progress at a glance (9.6) | BE2-3 | Another instructor and the linked parent read the ratings; an unlinked parent gets 403. Tier 1 test A30. |
| BE1-9 | 9.5–11 | Practice tests and the readiness list | DB-8 (questions) | Answers never leave the server before submission |
| BE1-10 | 11–12 | Notifications API: list, read, read all | — | The bell count changes after an office booking |
| BE1-11 | 12–12.5 | Course sessions (simulator, theory, road signs) and `GET /parent/learners` | — | The 5th simulator session is refused (CP3) |
| BE1-12 | 12.5–14 | Licences and the tracker (9.8) | — | Each seeded case shows the right stage |
| BE1-13 | 14–16 | Driving tests: ranked cars, book, move, call off (9.8) | BE2-3 (the pick queries) | Tier 1 test A12: day 29 refused, day 30 accepted |
| BE1-14 | 16–17 | Outcomes and reviews (9.8) | — | Fail then pass leaves two rows (CP4) |
| BE1-15 | 17–17.5 | Change own password; office issues a temporary password (CS10) | BE2-1 | The old password stops working |
| BE1-16 | 17.5–19.5 | Run the whole demo (11.4 in `00_START_HERE.md`) on localhost; report each defect to its owner | everyone | Every step works twice in a row |
| BE1-17 | 19.5–21 | Redeploy to Render, smoke test, fill in the README run steps | — | Login to booking works on the deployed site (CP5) |
| BE1-18 | 21–24 | Tier 2 tests for your modules, Render cold-start check, rehearsal | — | — |

Base path `/api`. Roles: Ow, Of, In, Le, Pa. "self" means the signed-in learner's own record. "linked" means a parent linked to that learner. **T** marks a route that runs in one database transaction.

Permission is checked in three places, in this order: `authenticate` (valid token, active user), `requireRole(...)` on the route, then an ownership check inside the service ("is this learner mine", "is this lesson mine", "is this parent linked").

### 8.1 Sign-in and lookups

| Route | Who | Input | Success | Errors |
|---|---|---|---|---|
| `POST /auth/login` | anyone | `{ email, password }` | 200 `{ token, user: { id, fullName, role, learnerId?, instructorId? } }` | 401 `BAD_CREDENTIALS` |
| `GET /auth/me` | signed in | — | 200 `user` | 401 |
| `GET /courses` | signed in | — | 200 list | — |
| `GET /settings` | signed in | — | 200 `{ key: value }` | — |
| `GET /skills?vehicleType=` | signed in | — | 200 list | — |
| `GET /instructors` | Ow Of In | — | 200 `[ { id, fullName, isWoman, worksMorning, worksEvening, absentNow } ]`; hourly rate only for Ow | — |
| `POST /instructors`, `PATCH /instructors/:id` | Ow | `{ fullName, email, phone?, isWoman, worksMorning, worksEvening, hourlyRatePaise, isActive? }` | 201 with `temporaryPassword`; 200 on edit | 409 `EMAIL_IN_USE` |
| `PUT /settings/:key` | Ow | `{ value }` | 200 | 400 `BAD_SETTING` |
| `POST /auth/change-password` | signed in | `{ currentPassword, newPassword }` | 204 | 401 `BAD_CREDENTIALS`, 400 |
| `POST /users/:id/temporary-password` | Of Ow for learner and parent logins; Ow for staff logins | — | 200 `{ temporaryPassword }`, shown once | 403 |
| `GET /health` (no `/api` prefix) | anyone | — | 200 `{ status: "ok" }` | — |

### 8.2 Admissions

| Route | Who | Input | Success | Errors | T |
|---|---|---|---|---|---|
| `POST /enquiries` | Of Ow | `{ source, learnerId? or learner: { fullName, phone, email?, dateOfBirth?, address? }, vehicleType, courseId?, hasLearnerLicence, wantsTrial, pickupAddress?, pickupTimeNote?, enquirerName?, enquirerPhone?, notes?, followUpOn? }` | 201 enquiry with its learner | 400 | T |
| `GET /enquiries?status=` | Of Ow | — | 200 list: overdue follow-ups first, then by follow-up date, then oldest | — | |
| `PATCH /enquiries/:id` | Of Ow | `{ followUpOn?, notes?, status?: "closed" }` | 200 | 409 `ENQUIRY_ALREADY_ENROLLED` | |
| `POST /enquiries/:id/trial` | Of Ow | `{ startsAt, womanInstructor?, pickup?, pickupAddress? }` | 201 lesson | 409 `SLOT_UNAVAILABLE` | T |
| `POST /enquiries/:id/enrol` | Of Ow | enrol body, below | 201 `{ enrolment, invoice, learnerLogin, parentLogin? }` | 409 `ENQUIRY_ALREADY_ENROLLED { enrolmentId }`, 409 `EMAIL_IN_USE` | T |
| `POST /learners/:id/enrolments` | Of Ow | enrol body (for a further course, no enquiry) | same | same | T |
| `GET /learners?q=` | Of Ow In | at least 2 characters; matches name, phone or learner code | 200, at most 20 | — | |
| `GET /learners/:id` | Of Ow, Le self | — | 200 profile, courses with counts, balance | 403 | |
| `GET /learners/:id/history` | Of Ow | — | 200 `[ { at, type, text } ]`, newest first | — | |
| `PATCH /learners/:id` | Of Ow | contact fields | 200 | 400 | |
| `POST /learners/:id/files?kind=` | Of Ow, Le self | raw file body; `Content-Type` jpeg, png or pdf; file name in the query string (`&filename=`) | 201 `{ id, kind, filename, sizeBytes }` | 400 `FILE_TYPE`, 413 `FILE_TOO_LARGE` | T |
| `GET /learners/:id/files` | Of Ow, Le self | — | 200 list without contents | 403 | |
| `GET /files/:id` | Of Ow, Le self | — | 200 the bytes | 403 | |
| `GET /enrolments/:id` | Of Ow, Le self | — | 200 enrolment, counts, sessions, `formText`, `signedAt` | 403 | |
| `PATCH /enrolments/:id` | Of Ow | `{ llTestOn?, wantsPickup?, pickupAddress?, wantsWomanInstructor? }` | 200 | 400 | |
| `POST /enrolments/:id/sign` | Le self | `{ signaturePng }` (base64) | 200 `{ signedAt }` | 409 `ALREADY_SIGNED` | T |
| `POST /enrolments/:id/sessions` | Of Ow In | `{ kind: "simulator" or "theory" or "road_signs", attendedOn }` | 201 | 409 `NOT_IN_COURSE`, 409 `NO_SESSIONS_LEFT` | T |

Enrol body: `{ courseId, wantsPickup, pickupAddress?, wantsWomanInstructor, learnerEmail, parent?: { fullName, email, phone? }, governmentFees?: [ { description, amountPaise } ], lessonsPurchased?, vehicleType? }`. The last two are for Refresher only. `dateOfBirth` is also required here when the learner record has none (CS14).

Uploading ID proof or address proof again replaces the earlier file. Photos add.

Same phone (CS5): before saving a new enquiry the form calls `GET /learners?q=<phone>`. If anyone is found, the office picks that person, and the form sends `learnerId`, or confirms a new one.

### 8.4 Training

| Route | Who | Input | Success | Errors | T |
|---|---|---|---|---|---|
| `POST /lessons/:id/complete` | In (the lesson's own), Of Ow | `{ actualMinutes, note, ratings: [ { skillId, rating } ] }` | 200 lesson | 409 `LESSON_NOT_BOOKED`, 409 `LESSON_NOT_STARTED`, 409 `LESSON_NEEDS_RESCHEDULE` | T |
| `POST /lessons/:id/no-show` | In (the lesson's own), Of Ow | — | 200 lesson | 409 `LESSON_NOT_BOOKED`, 409 `LESSON_NOT_STARTED`, 409 `LESSON_NEEDS_RESCHEDULE` | T |
| `GET /learners/:id/progress` | In, Of Ow, Le self, Pa linked | — | 200 `{ lessons: { entitled, counted, left }, skills: [ { skillId, name, latestRating, ratedOn, timesPractised } ], notes: [ { date, instructorName, note } ] }` | 403 | |
| `GET /parent/learners` | Pa | — | 200 linked learners | — | |
| `GET /quiz/questions` | Le | — | 200 `[ { id, topic, question, options } ]`, never the answers | — | |
| `POST /quiz-attempts` | Le | `{ answers: [ { questionId, option } ] }` | 201 `{ score, total, results: [ { questionId, chosen, correctOption } ] }` | 400 | |
| `GET /quiz-attempts?learnerId=` | Le self, Of Ow | — | 200 list | 403 | |
| `GET /readiness?from=&to=` | Of Ow | dates of the learner's-licence test | 200 `[ { learner, llTestOn, attempts, latestPercent, status } ]`; status is `ready`, `not_ready` or `not_assessed` | — | |

A skill never practised has `latestRating: null`. It is shown as "not yet practised", not as a low score.

### 8.5 Licensing

| Route | Who | Input | Success | Errors | T |
|---|---|---|---|---|---|
| `GET /licence-tracker` | Of Ow | — | 200 one row per learner on a course that is not for licence holders: stage, documents, `llTestOn`, licence dates, days to expiry, test, flags | — | |
| `GET /learners/:id/licence` | Le self, Of Ow | — | 200 the same for one learner | 403 | |
| `POST /learners/:id/licences` | Of Ow | `{ vehicleType, licenceNumber?, issuedOn }` | 201 with `earliestTestOn`, `expiresOn` | 400 `ISSUE_DATE_IN_FUTURE` | |
| `GET /enrolments/:id/test-cars?startsAt=` | Of Ow | — | 200 `[ { vehicleId, label, practiceMinutes, free } ]`, most practised first | — | |
| `POST /driving-tests` | Of Ow | `{ enrolmentId, startsAt, vehicleId? }` | 201 `{ test, balancePaise }` | 409 `NO_LICENCE`, `LEARNER_BUSY`, `TEST_TOO_EARLY { earliestTestOn }`, `LICENCE_EXPIRED { expiresOn }`, `TEST_ALREADY_SCHEDULED`, `VEHICLE_UNAVAILABLE { alternatives }` | T |
| `POST /driving-tests/:id/move` | Of Ow | `{ startsAt, vehicleId? }` | 200 | same | T |
| `DELETE /driving-tests/:id` | Of Ow | — | 204. The test is called off; the car and the learner are free again. | 409 `OUTCOME_ALREADY_RECORDED` | T |
| `POST /driving-tests/:id/outcome` | Of Ow | `{ outcome: "passed" or "failed" }` | 200 `{ test, next }` | 409 `OUTCOME_ALREADY_RECORDED`, 409 `TEST_NOT_STARTED` | T |
| `POST /reviews` | Le self | `{ enrolmentId, rating, comment? }` | 201 | 409 `NOT_PASSED`, 409 `ALREADY_REVIEWED` | |

### 8.8 Notifications

| Route | Who | Input | Success |
|---|---|---|---|
| `GET /notifications` | signed in | — | 200 `{ unread, items }`, own, latest 50 |
| `POST /notifications/:id/read` | signed in, own | — | 204 |
| `POST /notifications/read-all` | signed in | — | 204 |

### 8.9 Shapes worth fixing before anyone starts

Lesson:

```json
{ "id": 41, "kind": "course", "status": "booked", "learnerId": 12, "learnerName": "…", "enrolmentId": 9,
  "instructorId": 3, "instructorName": "…", "vehicleId": 7, "vehicleLabel": "Car 7",
  "startsAt": "2026-12-21T07:00:00+05:30", "endsAt": "2026-12-21T07:45:00+05:30",
  "pickup": true, "pickupAddress": "…", "needsReschedule": false }
```

Slot gone:

```json
{ "error": "That time has just been taken.", "code": "SLOT_UNAVAILABLE",
  "details": { "alternatives": ["2026-12-21T07:45:00+05:30", "2026-12-21T08:30:00+05:30"] } }
```

The error never names another learner.

Result of a breakdown, garage visit or absence:

```json
{ "moved": [ { "lessonId": 41, "startsAt": "…", "learnerName": "…", "learnerPhone": "…", "from": "Car 7", "to": "Car 3" } ],
  "needsReschedule": [ { "lessonId": 44, "startsAt": "…", "learnerName": "…", "learnerPhone": "…", "reason": "No free car at that time" } ] }
```

Owner report:

```json
{ "period": "month", "from": "2026-12-01", "to": "2026-12-21", "generatedAt": "…",
  "income": { "bySource": { "course_fee": 0, "extra_lesson": 0, "licence_service": 0, "refresher": 0 },
              "byCourse": [ { "courseId": 1, "name": "Two-Wheeler", "amountPaise": 0 } ],
              "gstPaise": 0, "governmentFeesPaise": 0 },
  "collected": { "cash": 0, "card": 0, "upi": 0 },
  "outstandingPaise": 0,
  "vehicles": [ { "vehicleId": 7, "label": "Car 7", "servicePaise": 0, "fuelPaise": 0, "totalPaise": 0, "breakdowns": 0 } ],
  "firstTryPassRate": { "passed": 0, "attempts": 0, "rate": null },
  "enquiryConversion": { "enrolled": 0, "enquiries": 0, "rate": null },
  "instructorPay": [ { "instructorId": 1, "name": "…", "minutes": 0, "payPaise": 0 } ] }
```

`rate` is `null` when there is nothing to divide by. The screen shows "not available".

### 8.10 Where double submissions are stopped

| Action | Guard |
|---|---|
| Enrol the same enquiry twice | Enquiry row locked; if already enrolled, 409 with the existing enrolment id. `enrolments.enquiry_id` is unique as a backstop. |
| Complete a lesson twice | Lesson row locked; status must be `booked`. |
| Record a payment twice | The form sends a one-time `clientRef`. A repeat returns the first receipt (CS8). The invoice row is also locked and the amount cannot exceed the balance. |
| Book the same lesson twice | The learner's own reservation refuses the second one (CS1). |
| Sign twice | 409 `ALREADY_SIGNED`. |
| Record a test outcome twice | 409 `OUTCOME_ALREADY_RECORDED`. |
| Report a broken car twice | 409 `ALREADY_UNAVAILABLE`. |

## Rules for your modules

### 9.1 Time

```text
IST = UTC + 5 h 30 min, all year
istDate(t)      = calendar date of t in IST
istMinutes(t)   = minutes after midnight of t in IST
instant(d, m)   = the moment that is m minutes after midnight IST on date d
overlap(a, b)   = a.start < b.end and b.start < a.end        # 7:00–7:45 and 7:45–8:30 do not overlap
```

### 9.6 Completing a lesson

```text
completeLesson(actor, lessonId, actualMinutes, note, ratings):
  BEGIN
    lock the lesson row
    409 LESSON_NOT_BOOKED unless booked;  409 LESSON_NOT_STARTED if now < starts_at
    409 LESSON_NEEDS_RESCHEDULE if the lesson is flagged needs_reschedule      # move or cancel it first
    403 unless actor is owner, office, or this lesson's instructor
    400 if a rated skill is for the other vehicle type, a rating is not 1–3, or actualMinutes is not 0–240
    status = completed;  actual_minutes;  completed_at = now;  instructor_note = note
    pay_rate_paise = the instructor's hourly rate now
    insert the ratings
  COMMIT
```

Only skills that were practised are sent. The rest stay "not yet practised".

```text
markNoShow(actor, lessonId):                                   # CS9
  BEGIN
    lock the lesson row
    409 LESSON_NOT_BOOKED unless booked;  409 LESSON_NOT_STARTED if now < starts_at
    409 LESSON_NEEDS_RESCHEDULE if the lesson is flagged needs_reschedule      # move or cancel it first
    403 unless actor is owner, office, or this lesson's instructor
    status = no_show                                           # counts against the course; no minutes; no pay
    notify the learner
  COMMIT
```

### 9.8 Licence dates, test booking, outcome

```text
earliest_test_on = issued_on + 30 days            # database column
expires_on       = issued_on + 6 calendar months  # database column; 31 Aug gives 28 Feb

stage(enrolment), first match wins:
  a passed test exists                               → Passed
  latest test failed and none is scheduled           → Failed, needs new test date
  a test is scheduled                                → Test booked
  a licence exists and today > expires_on            → Licence expired
  a licence exists and today < earliest_test_on      → Waiting (30 days)
  a licence exists                                   → Eligible for test
  ll_test_on is set                                  → Learner's licence test scheduled
  ID proof, address proof and a photo are on file    → Documents collected
  otherwise                                          → Documents pending

flag LICENCE_EXPIRING when expires_on is within licence_reminder_days and no test is passed
```

```text
bookTest(enrolmentId, startsAt, vehicleId?):
  licence = the learner's latest licence for this vehicle type        → 409 NO_LICENCE
  d = istDate(startsAt)
  409 TEST_TOO_EARLY   if d < licence.earliest_test_on                 # day 29 refused, day 30 accepted
  409 LICENCE_EXPIRED  if d > licence.expires_on
  BEGIN
    lock the enrolment row;  409 TEST_ALREADY_SCHEDULED if one is open
    attempt_no = 1 + tests of this enrolment that have an outcome
    409 LEARNER_BUSY if the learner has a reservation overlapping the test time            # CS1
    if the course includes the school car on test day (Car + Licence):
        ranked = vehicles of the type, by this learner's completed minutes (most first), then id
        car = vehicleId if given, else ranked[0]
        lock the car row;  it must be insured on that date, not be unavailable, and have no reservation
            overlapping [startsAt, startsAt + test_block_minutes)
        if it is busy: ROLLBACK; 409 VEHICLE_UNAVAILABLE { alternatives: ranked, each marked free or not }
        insert the test; insert its vehicle reservation and the learner's   (23P01 on the vehicle: the same 409)
    else:
        insert the test with no vehicle; insert the learner's reservation
    notify the learner
  COMMIT
  return the test and the learner's unpaid balance          # CS6: shown to the office; never blocks
```

"Day 30" means issue date + 30 days. A test on the expiry date itself is accepted. Both are my reading of "at least 30 days" and "runs out after six months".

```text
recordOutcome(testId, outcome):
  BEGIN
    lock the test row;  409 OUTCOME_ALREADY_RECORDED unless scheduled;  409 TEST_NOT_STARTED if now < starts_at
    set outcome and outcome_recorded_at = now
    end the test's reservations at now if they run past it            # the car is free again
    passed:  mark the enrolment completed
             notify the learner: review request (link to L8) and the courses they have not taken
    failed:  notify the learner: extra lessons can be booked at the set price; a new date will follow
             next = { earliestRetestOn: the later of tomorrow and earliest_test_on, licenceExpiresOn }
             the learner now shows as "Failed, needs new test date" until a new test is booked
  COMMIT
```

```text
cancelTest(testId):                                   # the test is called off
  BEGIN
    lock the test row;  409 OUTCOME_ALREADY_RECORDED unless scheduled
    delete the test                                   # its reservations go with it
    notify the learner
  COMMIT
```

A called-off test is not an attempt, so it leaves no row and uses no attempt number. Every attempt is its own row, so a later pass never hides a first-try fail. The PDF gives no waiting time between a fail and a retest, so none is applied.

No safe match: if the earliest retest date is after the licence expiry, the office sees both dates side by side and nothing is booked.

The test-car check uses the same "free vehicle" query BE2 writes for booking (9.3 in `BACKEND_2.md`). Ask BE2 to export it rather than writing a second one.

### 11.6 Render

Adapted from the reference's working `render.yaml`; field names checked against Render's Blueprint reference today. Not deployed.

```yaml
databases:
  - name: firstgear-db
    plan: free
    databaseName: firstgear
    user: firstgear
    postgresMajorVersion: '18'

services:
  - type: web
    name: firstgear-api
    runtime: node
    plan: free
    buildCommand: cd backend && npm ci --include=dev && npm run build
    startCommand: cd backend && node dist/db/migrate.js && { [ "$SEED_DEMO_DATA" != "true" ] || node dist/db/seed.js; } && exec node dist/server.js
    healthCheckPath: /health
    envVars:
      - { key: NODE_VERSION, value: '22' }
      - { key: NODE_ENV, value: production }
      - key: DATABASE_URL
        fromDatabase: { name: firstgear-db, property: connectionString }
      - { key: JWT_SECRET, generateValue: true }
      - { key: JWT_EXPIRES_IN, value: 8h }
      - { key: FRONTEND_URL, value: https://firstgear-web.onrender.com }
      - { key: SEED_DEMO_DATA, value: 'true' }
      - { key: DEMO_PASSWORD, sync: false }

  - type: web
    name: firstgear-web
    runtime: static
    buildCommand: cd frontend && npm ci --include=dev && npm run build
    staticPublishPath: ./frontend/dist
    envVars:
      - { key: NODE_VERSION, value: '22' }
      - { key: VITE_API_URL, value: https://firstgear-api.onrender.com/api }
    routes:
      - { type: rewrite, source: /*, destination: /index.html }
```

Leave each service's Root Directory empty, so it is the repository root. The API reads `../database/migrations`, which is missing if the root is set to `backend`. The build compiles `src/db` into `dist/db`, which is where the start command looks (checked).

Put all three in one region. If the service names are taken, Render gives different URLs; then update `FRONTEND_URL` and `VITE_API_URL` and redeploy both.

Checks after each deploy:

1. `/health` answers.
2. The site loads, and a direct visit to a deep link such as `/office/enquiries` loads too.
3. Login works (proves the API URL and the CORS origin).
4. One booking from login to confirmation.
5. The API log shows the migrations as already applied on the second start.

Reseeding before judging, from a laptop, because the free tier has no shell:

```bash
DATABASE_URL='<External Database URL from the Render dashboard>' DATABASE_SSL=true \
ALLOW_SEED_RESET=true DEMO_PASSWORD='<the demo password>' \
npm run seed --prefix backend -- --reset --demo-now=2026-12-21T06:10:00+05:30
```

Then restart the API from the Render dashboard so it reads the new clock offset.

Optional during judging only: a laptop requests `/health` every 10 minutes so the API does not sleep. Stop it afterwards. It guarantees nothing.

If Render fails:

| What failed | Do |
|---|---|
| Static site only | Deploy `frontend/` to Vercel with `VITE_API_URL` set and a rewrite of every path to `/index.html`. Add the Vercel origin to `FRONTEND_URL`. |
| API or database | Demo on localhost. Keep it seeded and rehearsed. |
