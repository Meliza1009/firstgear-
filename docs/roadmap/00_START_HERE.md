# FirstGear — start here

Driving School Management System for the Odoo hackathon. One React app, one Express API, one PostgreSQL database. It follows a learner from the first phone call to the licence, through the six scenes of the problem statement: enquiry and enrolment, the 7 AM booking rush, lesson progress, licence dates and test day, the broken car, and the owner's month-end numbers.

Everyone reads this file. Then each person works from their own file, top to bottom.

## Who does what

| Lane | Owns in the repository | Roadmap file |
|---|---|---|
| **FE** frontend | `frontend/` except the screens named below | `FRONTEND.md` |
| **BE1** backend | `backend/src/app.ts`, `server.ts`, `config.ts`, `clock.ts`, `lib/errors.ts`, `lib/time.ts`, `lib/validation.ts`, `lib/notify.ts`, `middleware/error.ts`, `modules/lookups`, `modules/admissions`, `modules/training`, `modules/licensing`, `modules/notifications` (API), `backend/tests/helpers.ts`, `render.yaml` | `BACKEND_1.md` |
| **BE2** backend | `backend/src/lib/jwt.ts`, `lib/password.ts`, `lib/mailer.ts`, `middleware/auth.ts`, `modules/auth`, `modules/scheduling`, `modules/fleet`, `modules/finance`, `modules/notifications/jobs.ts`, and the fleet screens `frontend/src/pages/office/Fleet*` | `BACKEND_2.md` |
| **DB** database | `database/migrations/`, `backend/src/db/`, `lib/money.ts`, `modules/finance/invoice.ts`, `modules/reports`, and the owner screens `frontend/src/pages/owner/*`, `frontend/src/pages/AccountPage.tsx` | `DATABASE.md` |

## Credit

The skeleton (folders, lockfiles, configs) was pushed by FE. Everything else is written and committed by its owner.

- Work on your own branch: `fe/…`, `be1/…`, `be2/…`, `db/…`. Small commits, clear messages.
- Merge into `main` at every checkpoint, and earlier whenever something another lane is waiting for is ready.
- A commit carries only your own name. No co-author lines and no AI tool names in commit messages (`AGENTS.md` tells your agent the same).
- Never commit a file from someone else's lane. If their code blocks you, tell them; they fix it and commit it.
- Pull `main` before you start each step.

## Setup, once

Node 22 and npm. Then:

```bash
git clone https://github.com/Mevinb/firstgear-.git && cd firstgear-
cp .env.example .env            # set JWT_SECRET and DEMO_PASSWORD
npm ci --prefix backend
npm ci --prefix frontend
npm run dev --prefix frontend   # http://localhost:5173 shows the placeholder page
```

PostgreSQL: DB posts the install steps in the first half hour (`DATABASE.md`, step DB-1).

**Use `npm ci`, never a bare `npm install`.** npm 10.9.9 crashes when it has to work out the dependency tree from nothing (`Cannot read properties of null (reading 'edgesOut')`). The two `package-lock.json` files are what make the install work. Do not delete them. Do not add, remove or upgrade a package.

## The 24 hours

| Checkpoint | Hour | What must work, on `main`, on localhost | Steps that must be merged |
|---|---:|---|---|
| CP1 | 2 | The login page signs in against the real API | FE-1, BE1-1, BE2-1, DB-1 to DB-3 |
| CP2 | 7 | Office enrols from an enquiry without retyping. Two windows try the same last slot: one wins, the other is offered other times. | FE-2 to FE-5, BE1-2 to BE1-7, BE2-2 to BE2-4, DB-4 to DB-7 |
| CP3 | 12 | Instructor reports a broken car; office sees the alert, the moved lessons and the one that could not move. A substitute instructor sees the earlier ratings and completes the lesson. | FE-6 to FE-9, BE1-8 to BE1-11, BE2-5 to BE2-7, DB-8, DB-9 |
| CP4 | 17 | Day 29 test refused, day 30 accepted; the test car shows on the calendar; a moved lesson has one reminder | FE-10 to FE-12, BE1-12 to BE1-14, BE2-8 to BE2-10, DB-10, DB-11 |
| CP5 | 21 | Feature freeze. The whole demo runs on localhost and on Render. | everything else |
| — | 21–24 | Checks, fixes, two rehearsals | — |

At a checkpoint everyone stops, pulls `main`, runs the app and tries the stated thing together. If it does not work, nobody starts the next phase until it does.

If time runs short, these go first, in this order, and the demo says so: adding vehicles and instructors (CS12), the settings screen (CS11), the age prompt (CS14), the same-phone prompt (CS5), the review form (L8), the learner's licence page (L6). The rules CS1, CS2, CS3, CS8 and CS9 are never cut.

## Pieces every lane relies on

Build these with exactly these names, so code written by four people fits together.

| File | Owner | Must export |
|---|---|---|
| `backend/src/config.ts` | BE1 | `config`: `nodeEnv`, `isProduction`, `isTest`, `port`, `databaseUrl`, `databaseSsl`, `jwtSecret`, `jwtExpiresIn`, `frontendUrls` (array), `smtp` (`host`, `port`, `from`) |
| `backend/src/clock.ts` | BE1 | `clock.now(): Date`, `clock.setOffsetSeconds(n)`, `clock.setTestNow(date or null)` (tests only) |
| `backend/src/lib/errors.ts` | BE1 | `HttpError(status, code, message, details?)`, `badRequest(code, message, details?)`, `unauthorized()`, `forbidden()`, `notFound()`, `conflict(code, message, details?)` |
| `backend/src/lib/time.ts` | BE1 | `istDate(d)`, `istMinutes(d)`, `instantFromIst(date, minutes)`, `addDays(date, n)`, `clockToMinutes('06:00')`, `overlaps(aStart, aEnd, bStart, bEnd)` |
| `backend/src/lib/notify.ts` | BE1 | `notify(client, { userId, kind, title, body, link?, dedupeKey? })`: inserts one notice, does nothing if the dedupe key exists |
| `backend/src/middleware/error.ts` | BE1 | `errorHandler`, `notFoundHandler` |
| `backend/tests/helpers.ts` | BE1 | `app`, `api()`, `resetDatabase()`, `closeDatabase()`, `createUser(role)` returning `{ id, email, password, token, auth }` |
| `backend/src/db/pool.ts` | DB | `pool`, `query(text, params?, client?)`, `withTransaction(fn)`, type `DbClient`. BIGINT comes back as a number, DATE as `'YYYY-MM-DD'`. |
| `backend/src/db/migrate.ts` | DB | `migrate(db?, log?)`; also runs as a script. Applies `database/migrations/*.sql` in name order. |
| `backend/src/db/seed.ts` | DB | `seed({ reset?, demoNow? })`; script flags `--reset`, `--demo-now=<ISO time>` |
| `backend/src/lib/money.ts` | DB | `splitInclusive(grossPaise, rateBp)` returning `{ taxablePaise, gstPaise }`, `lessonPayPaise(minutes, hourlyRatePaise)` |
| `backend/src/lib/jwt.ts` | BE2 | `ROLES`, type `Role`, `signToken(userId, role)`, `verifyToken(token)` |
| `backend/src/lib/password.ts` | BE2 | `hashPassword(pw)`, `verifyPassword(pw, hash)`, `temporaryPassword()` |
| `backend/src/middleware/auth.ts` | BE2 | `authenticate`, `requireRole(...roles)`, `currentUser(req)`, `STAFF` (`owner`, `office`), type `AuthUser` = `{ id, email, fullName, role, learnerId, instructorId }` |
| `backend/src/modules/<name>/routes.ts` | its lane | `<name>Router`, an Express `Router` with full paths such as `/lessons/:id/move` |
| `frontend/src/api/client.ts` | FE | Axios instance `api` (adds the token, base URL from `VITE_API_URL`), `errorMessage(error)` |
| `frontend/src/components/ui/*`, `frontend/src/layouts/*` | FE | Used by every screen, including the ones BE2 and DB build |

How `app.ts` wires the routers (BE1): Helmet, CORS for `config.frontendUrls`, JSON body up to 1 MB, `GET /health`. Under `/api`: the auth router first (login is the only public route), then `authenticate` once, then every other router. So a module's routes never call `authenticate` themselves; they only add `requireRole(...)`.

A route that is declared but not built yet answers 501 with `code: "NOT_IMPLEMENTED"`, so FE can tell "not ready" from "broken".

### 5.3 Conventions everyone follows

| Topic | Rule |
|---|---|
| URL | Everything under `/api`. Health check at `/health`. |
| Errors | `{ "error": "sentence for a person", "code": "MACHINE_CODE", "details": … }`. 400 bad input, 401 not signed in, 403 not allowed, 404 not found, 409 the state does not allow it. |
| Validation | Zod on `body`, `params`, `query`. A Zod failure returns 400 with `details: [{ path, message }]`. The form puts each message on its field. |
| Login | `Authorization: Bearer <token>`. Token holds user id and role. The user row is re-read on every request. |
| Time | Stored as `timestamptz`. Sent as ISO 8601 with offset. Pune time is UTC+05:30 all year. "Today", "this week", "this month" always mean Pune dates. SQL uses `AT TIME ZONE 'Asia/Kolkata'`; the database session time zone is never relied on (I confirmed it gives the wrong date otherwise). |
| Clock | Code calls `clock.now()` and passes the value into SQL. No `new Date()` and no SQL `now()` for business times. This is what makes the 3-hour and 30-day rules testable. It includes `created_at` on notices, so the bell shows demo time. |
| Money | Whole paise, as integers, in the database and in JSON (`amountPaise`). Formatted only on screen. |
| Transactions | `withTransaction(fn)` with one client. Lock order is always: enquiry, enrolment, lesson, invoice, instructor, vehicle. Notices are inserted inside the transaction. Email is sent after commit. |
| SQL | Parameterised only. No ORM. |
| Never logged | Passwords, tokens, file contents. |

### 7.1 The five roles

All five come from the PDF: the owner (p.5), the office team (p.1), instructors, learners, and the parent paying for the course (p.4). There is no mechanic login.

| Role | Can do | Cannot do |
|---|---|---|
| Owner | Everything the office can, plus reports, settings, and adding or editing instructors | — |
| Office | Enquiries, enrolment, calendar, absences, licences, fleet (including adding vehicles), fines, bills, payments, new temporary passwords | See owner reports; change settings |
| Instructor | See own day, see any learner's progress, complete own lessons or mark a no-show, record course sessions, report a breakdown | Book, move or cancel lessons; see money |
| Learner | Own lessons, progress, practice tests, documents, signature, licence dates, bills, review | See anyone else |
| Parent | Read-only progress of the learners the office linked to them. A parent marked as paying also sees the bills and the balance. | Change anything; see documents |

Owner and office logins come from the seed. Instructors come from the seed or are added by the owner. Learner and parent logins are created by the office at enrolment, with a temporary password shown once. Everyone can change their own password.

## Decisions already made

| Question | Decision |
|---|---|
| Packages | Only what is in the two `package.json` files. Nothing is added. |
| GST | Charged at 18% (SAC 999294). Course prices already include it. The printed bill shows CGST 9% and SGST 9%. |
| Government licence fees | Typed in by the office, shown apart, no GST added, on top of the course price |
| Demo clock | Kept. `settings.clock_offset_seconds` shifts `clock.now()` so the 6:15 AM and 7 AM scenes can be shown at any hour. |
| Email | Sent only where SMTP is reachable. On Render's free tier it is not, so reminders are in-app there. |

### 6.6 Settings

**[SAMPLE]** marks a value the problem statement does not give. It is the team's default and the owner can change it.

| Key | Value | Source |
|---|---|---|
| `opening_time`, `closing_time` | 06:00, 20:00 | PDF p.3 |
| `late_cancel_hours` | 3 | PDF p.3 |
| `extra_lesson_price_paise` | 45000 | PDF p.3 gives ₹450 as an example |
| `morning_shift` | 06:00–13:00 | **[SAMPLE]** |
| `evening_shift` | 13:00–20:00 | **[SAMPLE]** |
| `slot_step_minutes` | 15 | **[SAMPLE]** |
| `pickup_gap_minutes` | 15 | **[SAMPLE]** travel gap before and after a pick-up lesson (CS2) |
| `gst_rate_bp` | 1800 (18%) | Decided: 18%, SAC 999294. Owner can change it. |
| `prices_include_gst` | true | Decided: yes |
| `quiz_question_count` | 10 | **[SAMPLE]** |
| `quiz_ready_percent` | 80 | **[SAMPLE]** |
| `vehicle_reminder_days` | 14 | **[SAMPLE]** |
| `licence_reminder_days` | 30 | **[SAMPLE]** |
| `test_block_minutes` | 120 | **[SAMPLE]** how long the car is held on test day |
| `week_starts_on` | Monday | **[SAMPLE]** |
| `clock_offset_seconds` | 0 | Demo clock, see 11.3 |

Three more choices the PDF leaves open, stated here so nobody is surprised: a trial lesson lasts as long as a normal lesson for that vehicle and is not billed; every instructor can teach both cars and scooters; skill ratings are 1 "still goes wrong", 2 "getting there", 3 "fine".

## Common-sense rules that are part of the build

None of these is a sentence in the PDF. Each is here because, without it, the system would allow something impossible or plainly wrong, or a PDF sentence would fail in everyday use. "Was" shows where the first version of this plan had wrongly put it. Strike a line and the matching parts of sections 6 to 11 go with it.

| # | What is built | Why it is common sense | Was |
|---|---|---|---|
| CS1 | A learner cannot be in two lessons, or in a lesson and their own driving test, at the same time | One person cannot be in two cars | N4 |
| CS2 | A lesson with home pick-up holds its instructor and car for a travel gap before and after (`pickup_gap_minutes`, sample 15) | An instructor cannot finish at one gate and start at another in the same minute | N3 |
| CS3 | A vehicle is not offered for any date after its insurance ends. Lessons already booked past that date are listed for the office. | A learner must not be sent out in an uninsured vehicle. The PDF itself raises the expiring insurance (p.4). | N9 |
| CS4 | Every open enquiry has a follow-up date. Overdue ones come first. | The PDF's first complaint is that enquiries "get forgotten" (p.2). A list nobody is prompted to open does not fix that. | N12 |
| CS5 | When an enquiry is logged, learners already on file with the same phone are shown. The office picks one or adds a new person. | Otherwise the same person is typed in twice, which R1.4 exists to prevent. Families share phones, so it is a choice, not an automatic merge. | N11 |
| CS6 | The learner's unpaid balance is shown when a test is booked, and the dues list shows who has a test coming. Booking is not blocked. | "…and the rest before their test" (p.5) only works if the office sees the balance at that moment | N10 |
| CS7 | A fine between lessons goes to the instructor who last had that vehicle that day, or the next one if it was the first trip. Marked "between lessons". The office can change it. | The PDF says *every* fine. Cars are also driven between lessons. | N15, in part |
| CS8 | The payment form sends a one-time reference. A repeat of the same submission returns the first receipt. | A double click must not record ₹5,250 twice | N19, in part |
| CS9 | "Did not come": after the start time the instructor or the office marks a no-show. It counts against the course like a late cancellation. No minutes, no pay. | If cancelling two hours before counts, not turning up cannot be free | N22, in part |
| CS10 | Everyone can change their own password. The office can issue a new temporary password. | Logins start with a temporary password handed over at the desk | 3.2 |
| CS11 | The owner can edit the settings: prices, GST rate, shift hours, gaps, pass mark, lead times | The sample values must be changeable without a developer | 3.2 |
| CS12 | Office and owner can add and edit vehicles. The owner can add and edit instructors. | A school buys a car or hires an instructor. Lowest priority of the 14, because the seed covers the demo. | 3.2 |
| CS13 | A parent marked as paying sees the bills and the balance, read-only | The person paying should see what is owed | — |
| CS14 | Date of birth is required at enrolment. The screen shows the age and asks the office to confirm when the learner is under 18. No legal age rule is coded. | The PDF's own example is a son who "has just turned 18" (p.3) | — |

## Deliberately not built

Do not add these, even if they seem useful. "What the plan does instead" is what to build.

"Handoff" gives the section of the handoff file. "Later" is a rough size if the team wants it.

| # | Handoff item | Handoff | What the PDF says | What the plan does instead | Later |
|---|---|---|---|---|---|
| N1 | Guardian emergency contact required before any enrolment; emergency call button | 1, 3.1, 4, 11 | Nothing about emergency contacts | Not a separate field. When a parent enrols the learner, the parent's name and phone are on the enquiry and on the parent login. | Small |
| N2 | Parent access off by default; learner invites, grants and revokes; revocation applies to open sessions | 1, 3.3, 4, 6, 7 | "…and so should the parent paying for the course" (p.4) | Office links the paying parent at enrolment. That parent gets read-only progress. | Medium |
| N5 | Credit ledger with reserve, transfer and settle events | 3.2, 8.3 | "should count down on its own" | Count derived from lesson rows | Not needed |
| N6 | Audit trail and assignment history | 7 | Nothing | The notices sent to the learner are the record of each change | Medium |
| N7 | Preview, approve, then apply a recovery plan, with staleness recheck | 3.5, 8.2 | "its lessons should move to another car" | Lessons move automatically; office sees the result list | Medium |
| N8 | Log of the mechanic's phone updates; repair case closing | 3.5, 8.2 | Nothing about a repair workflow | Office presses "Back in service". The repair cost is entered as a service record. | Small |
| N13 | Simulator slot booking and theory seat limits | 3.2, 8.1 | Course contents only; no scene books one | Attendance records. The 5th simulator session is refused. | Medium |
| N14 | Printed licence expiry and mismatch flag | 3.4, 8.4 | "runs out after six months" | Expiry is always issue date + 6 months | Small |
| N15 | The rest of driver tracking: instructor take-overs during a lesson, trip logs | 3.5, 4 | "traced to whoever was driving" | CS7 covers the gaps between lessons. During a lesson both people are shown. | Medium |
| N16 | Instalment schedules with due dates, refunds, one payment split across bills | 3.6, 7, 8.3 | Part payments | Many payments per bill; CS6 shows the balance before the test | Medium |
| N17 | Pay-rate history with effective dates | 7, 8.3 | "paid for the hours they taught" | Rate copied onto each lesson when it is completed | Small |
| N18 | Weak-topic analysis in readiness | 3.3 | "who is ready" | Latest score against a pass mark | Small |
| N19 | The rest of idempotency: keys on every request | 7 | Nothing | CS8 covers payments. Elsewhere, state checks return 409. | Small |
| N20 | Separate "delivery failed" and "read" tracking for notices | 8.2, 11 | Nothing | Read / unread, plus email status | Small |
| N21 | Collections by course on the cash date | 3.6 | "how much did we earn, from where" | Income by source from bills; cash collected by method | Medium |
| N22 | The rest of the open policies: late moves, lessons cut short | 12 | Only late cancellation is defined | See the defaults table in `00_START_HERE.md` | — |
| N23 | Owner restricted from personal details | 6 | Nothing | Owner can do everything the office can | Small |
| N24 | Keep-alive ping during judging | 9 | Nothing | Optional | — |

N13 is the nearest call. A simulator seats one learner at a time, so booking it is a real need. It stays out because no PDF scene uses it and it is a medium amount of work. Say the word and it moves to 3.1.

Because of this section, some lines in the handoff's own checklist (its section 11) do not apply: guardian checks, grant and revoke, the mechanic's update, instructor take-over.

Also not built: self-registration, password reset by email, a screen to edit the four courses, login rate limiting, other languages, and any WhatsApp, SMS, RTO or payment-gateway connection.

## Defaults for what the problem statement leaves open

The PDF does not settle these. Each has the default this plan uses. Change the default and the listed section changes with it.

| Question | PDF says | Plan's default | Affects |
|---|---|---|---|
| GST rate | "a clear bill with GST" | Decided: 18% | 6.6, 9.11 |
| Do course prices include GST? | Not stated | Decided: yes | 9.11 |
| Are government fees inside the course price? | "shown apart" | On top, typed by office | 9.11 |
| Learner moves a lesson with under 3 hours to go | Only cancellation is defined | Not allowed; office can | 9.5 |
| Learner does not turn up | Not stated | Counts, like a late cancellation. No pay. (CS9) | 9.6 |
| Travel gap around a pick-up | Not stated | 15 minutes before and after (CS2) | 6.6 |
| Vehicle with no insurance date on file | Not stated | Warning on the fleet screen; not blocked (CS3) | 9.2 |
| Minimum age | A son who "has just turned 18" | Age shown; office confirms under 18; no rule coded (CS14) | 3.1 |
| Lesson cut short | Not stated | Instructor enters the minutes actually taught; the lesson counts | 9.6 |
| Wait between a failed test and the next | Not stated | None | 9.8 |
| Is a trial lesson charged? | Not stated | No | 6.6 |
| Refresher: car or scooter? | Not stated | Chosen at enrolment | 2 |
| Shift hours | "morning and evening shifts" | 06:00–13:00, 13:00–20:00 | 6.6 |
| Can every instructor teach both vehicle types? | Not stated | Yes | 9.3 |
| How many theory classes? | "theory classes" | Not limited; attendance recorded | 2 |
| What is "the next course"? | "offered the next course" | The courses the learner has not taken | 9.8 |
| When on the day before is the reminder sent? | "the day before" | When the job first runs that day | 9.9 |
| Who is "the right person" for a breakdown? | Not named | Every office user and the owner | 9.7 |
| How long is the car held on test day? | Not stated | 120 minutes | 6.6 |
| Practice-test pass mark | Not stated | 80% of 10 questions | 6.6 |
| What the parent sees | "progress" | Lessons used and left, skills, notes | 7.1 |
| First day of the week | Not stated | Monday | 9.12 |

**Finished means:** a reviewer can follow one learner from enquiry to test result, explain every counted lesson and every rupee on the bill, and see who needs a call after a breakdown, using only the steps in this file.

### 11.1 Automated tests

Two tiers, so that writing tests never holds up the demo path.

- **Tier 1** is written with the feature and blocks its checkpoint. These are rules that are easy to get wrong and impossible to see by clicking: U1, U2, U3, U4, A5, A6, A7, A8, A12, A16, A20, A25, A26, A29, A30.
- **Tier 2** is everything else. It is written after CP4, when the six scenes work end to end. Until then, where a task's "Done when" names a tier 2 test, doing the same check by hand is enough. Any tier 2 test not reached is recorded as untested.

Unit tests (Vitest, no database):

| ID | Covers | Check |
|---|---|---|
| U1 | R2.1, R2.2, R2.3, C2 | Slots stay inside 06:00–20:00 (a 45-minute lesson may start 19:15, not 19:30). Shift, absence, breakdown and woman-instructor filters each remove what they should. A pick-up lesson needs the travel gap on both sides (CS2). A vehicle is not offered after its insurance ends (CS3). |
| U2 | R2.7 | Exactly 3 hours: not late. 2 h 59 min: late. Office cancellation: never late. |
| U3 | R6.4 | The five splits in 9.11. School fee + GST always equals the price. |
| U4 | R6.5 | Per-lesson pay rounding. Zero minutes gives zero. |
| U5 | — | 00:30 Pune time belongs to that Pune date. |
| U6 | R5.5 | Fine inside a lesson, on the boundary, between two lessons (goes to the earlier lesson's instructor), and on a day with no lessons (not traced). |
| U7 | R3.5 | At the pass mark: ready. Below: not ready. No attempts: not assessed. |

API tests (Supertest against `firstgear_test`, one file at a time):

| ID | Covers | Check |
|---|---|---|
| A1 | [STACK] | Every route refuses a missing token (401) and a wrong role (403) |
| A2 | R1.1–R1.4, R1.7 | Enquiry creates one learner. Trial attaches to it. Enrol reuses it. Enrol again: 409, still one enrolment. Search finds the learner three ways. Enrolling with no date of birth on file is refused (CS14). |
| A3 | R1.5 | Upload, download, same bytes. Second ID proof replaces the first. Wrong type and oversize refused. Another learner gets 403. |
| A4 | R1.6 | Sign once; second attempt 409; signature and time stored |
| A5 | R2.9, C2 | 15 requests at once for one start time, one instructor absent, one car unavailable. Successes never exceed the free instructors or the free cars. No two reservations overlap. Every refusal carries an alternatives list. |
| A6 | R2.9 | Two requests for the last free car: exactly one 201 |
| A7 | R2.4 | A move to a full slot returns 409 and the lesson is unchanged |
| A8 | R2.7 | Cancel at exactly 3 hours and at 2 h 59 through the API; counts differ by one |
| A9 | R2.6, R2.8 | Count falls with each completed lesson. Booking past the course needs confirmation and adds a ₹450 bill. |
| A10 | R3.1–R3.3 | Complete with ratings. Another instructor reads them. Linked parent reads them. Unlinked parent 403. Second completion 409. |
| A11 | R3.4, R3.5 | Questions come without answers. Score is computed on the server. Readiness list shows all three states. |
| A12 | R4.1, R4.2 | Test on day 29 refused, day 30 accepted, day after expiry refused. Stages correct. |
| A13 | R4.4 | Most-practised car is reserved. If a lesson holds it, 409 with ranked alternatives. Two tests cannot hold Car 4 together. The booking response carries the unpaid balance (CS6). A scheduled test can be deleted, which frees the car and allows a new booking. |
| A14 | R4.5, R4.6 | Fail then pass: two rows; first-try rate counts one fail; notices created for each outcome |
| A15 | R5.3, R5.4 | Breakdown with a spare car: lessons move, learners and office notified, no overlap |
| A16 | R5.4 | Breakdown with no spare car: lesson flagged, still not counted, restore clears the flag. The learner can move or cancel the flagged lesson inside 3 hours, and it never counts. |
| A17 | C2, R2.3 | Absent instructor: a learner who asked for a woman instructor only moves to a woman instructor, else is flagged |
| A18 | R5.1, R5.5 | Fleet records save. Fine during a lesson names both people. Fine between lessons names the instructor who last had the vehicle (CS7). |
| A19 | R6.4 | Bill returns school, GST and government subtotals separately; print page contains all three |
| A20 | R6.2, R6.3 | ₹5,250 UPI then ₹5,250 card on ₹10,500: balances 5,250 then 0. Overpayment 409. |
| A21 | R6.1 | Dues list equals bills minus payments per learner |
| A22 | R2.5, R4.3, R5.2 | Reminder job run twice: one notice each. Lesson moved to another day: old unread notice gone, new one created on the right day. |
| A23 | R6.1, R6.5, R6.6, R5.6 | Owner report for today, week, month equals `expected.ts`. Empty period gives `null` rates. |
| A24 | R6.7 | CSV contains no learner name, phone or email |
| A25 | CS1 | A learner with a lesson at 07:00 cannot book another that overlaps it, nor a driving test at that time: 409 `LEARNER_BUSY` |
| A26 | CS2 | After a pick-up lesson that ends at 07:45, the same instructor is refused at 07:45, accepted at 08:00 for a lesson without pick-up, and accepted at 08:15 for one with pick-up. With no pick-up on either lesson, 07:45 is accepted. |
| A27 | CS3 | A vehicle whose insurance ends on the 24th is offered on the 24th and not on the 25th. Lessons already booked after that date show in the fleet list. |
| A28 | CS4, CS5 | The enquiries list puts overdue follow-ups first. An enquiry sent with `learnerId` adds no new learner. |
| A29 | CS8 | The same `clientRef` sent twice gives one payment row and the same receipt number |
| A30 | CS9 | "Did not come" before the start time: 409. After it: the count rises by one; minutes and pay stay zero. |
| A31 | CS10 | After a password change the old one fails and the new one works. Office can issue a temporary password for a learner. A learner cannot issue one for anybody. |
| A32 | CS11 | Owner changes the extra-lesson price; the next extra lesson is billed at the new price. Office gets 403. |
| A33 | CS12 | A newly added vehicle can be booked. A newly added instructor can sign in and appears in availability. |
| A34 | CS13 | A paying parent reads the bill. A linked parent who is not paying gets 403. Neither can record a payment. |

The test helper drops and recreates the schema. It refuses to run unless the database URL contains `test`.

### 11.2 Manual checks

| ID | Check |
|---|---|
| M1 | Sign the enrolment form with a finger on a real phone |
| M2 | Print a bill and save it as PDF from the browser |
| M3 | Instructor, learner and parent screens at 360 px wide |
| M4 | Sign in as each of the five roles; each lands on its own home and cannot open the others |
| M5 | Render: first request after 15 idle minutes |
| M6 | Logging an enquiry with a phone already on file shows the prompt (CS5). Enrolling an under-18 learner asks for confirmation (CS14). |

Record each as passed, failed or untested, with the steps used.

### 11.5 Environment variables

Names only. Values never go into Git.

| Variable | Where | Purpose |
|---|---|---|
| `NODE_ENV` | backend | `development`, `test` or `production` |
| `PORT` | backend | API port, 4000 locally |
| `DATABASE_URL` | backend | PostgreSQL connection string |
| `DATABASE_SSL` | backend | `true` only when a laptop connects to Render's external URL |
| `TEST_DATABASE_URL` | backend | Throwaway database for tests |
| `JWT_SECRET` | backend | Token signing secret. Required in production. |
| `JWT_EXPIRES_IN` | backend | Token lifetime, `8h` |
| `FRONTEND_URL` | backend | The one browser origin CORS allows |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM` | backend | Optional. Unset means in-app reminders only. |
| `SEED_DEMO_DATA` | backend on Render | `true` seeds on start if the database has no users |
| `DEMO_PASSWORD` | backend | Password for seeded logins. No default in code. |
| `ALLOW_SEED_RESET` | backend | Must be `true` for `seed -- --reset` |
| `VITE_API_URL` | frontend, build time | API base URL, public |

### 11.3 Demo data and the demo clock

All people, phone numbers and plates are invented. Logins use `@firstgear.demo` addresses and the password from `DEMO_PASSWORD`.

| Group | Fixture | From |
|---|---|---|
| School | 4 courses, Car 1–12, Scooter 1–6, 10 instructors with shifts, some of them women | PDF p.1, p.3 |
| Scene 1 | A college student's scooter enquiry by call. An office worker's car enquiry asking for a trial. A second learner whose trial is already done, ready to enrol. A father's walk-in for his 18-year-old son. One enquiry whose follow-up date has passed. | PDF p.3 |
| Scene 2 | 15 learners with active courses, some wanting pick-up, some a woman instructor. One instructor absent that morning. One car at the garage. Two pick-up lessons close together, to show the travel gap. | PDF p.3 |
| Scene 3 | A learner with 11 completed lessons of 20: steering rated 3, reverse parking and hill start rated 1. Lesson 12 booked with an instructor who goes on leave. Ten learners with a licence test in the next 7 days: some ready, some not, some never tested. | PDF p.4 |
| Scene 4 | Licences issued 29 days ago, 30 days ago, and one about to expire with no test. One learner who failed, then passed. Two learners whose most-practised car is Car 4, wanting tests at overlapping times. A test taken last Friday whose result has not been entered. | PDF p.4 |
| Scene 5 | Car 7 with a pick-up lesson minutes away and more later that day. Another car with a service due in a few days. A scooter whose insurance ends next week. A red-light fine at a time covered by a lesson, and one in a gap. | PDF p.4 |
| Scene 6 | A Car + Licence bill with ₹5,250 paid by UPI and ₹5,250 owing. A learner who has paid nothing. Payments by cash, card and UPI. An extra-lesson bill. A Refresher bill. A licence-service line and government fee lines with sample amounts. Fuel and service costs. One late cancellation. | PDF p.5 |

`expected.ts` holds the totals these fixtures should produce, computed by hand. A23 compares the report to it.

**Demo clock [DEMO AID].** The scenes happen at 6:15 and 7 AM on a Monday. `settings.clock_offset_seconds` shifts `clock.now()`. Seeding with `--demo-now=2026-12-21T06:10:00+05:30` (21 December 2026 is a Monday) sets the offset so the app believes it is that Monday morning, and time then runs normally. The offset lives in the database, so it survives a Render restart. With offset 0 the app uses real time. If you decide against it, the seed is built around the real time instead, and the demo only works between 06:00 and about 19:00 Pune time.

### 11.4 Demo order

About 7 minutes. One learner is followed through; prepared records cover the date rules.

1. **Office, scene 1.** Find the learner whose trial is done. Enrol in Car + Licence. Add the father. Nothing is retyped. Learner signs on a phone.
2. **Learner, scene 2.** Book 07:00. In a second window another learner takes the last instructor; the first sees other times. Cancel one lesson early and one late; show the countdown differ.
3. **Instructor and office, scene 5.** "Car 7 won't start." Office bell. Moved lessons, and the one with no car, with the phone number to call. Show the insurance and service reminders. Enter the red-light fine; it names the lesson.
4. **Substitute instructor, scene 3.** Regular instructor marked on leave. Substitute opens lesson 12, sees weak reverse parking and hill start, completes it. Father signs in and sees the same progress.
5. **Office, scene 4.** Ready-for-test list. Day 29 refused, day 30 accepted with the practised car. Expiring licence. Record a fail for the prepared learner whose test was last Friday. Then show the prepared fail-then-pass learner and the review request.
6. **Office and owner, scene 6.** Take the second ₹5,250 by card. Print the bill. Owner dashboard: this month. Download the CSV.

Say during the demo: WhatsApp, RTO and payment gateways are not connected; email is not sent from Render.
