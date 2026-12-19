# Roadmap — BE2 (backend: sign-in, scheduling, fleet, money)

Give this file and `AGENTS.md` to your AI agent. Work the steps in order. Each module has `routes.ts` (HTTP, Zod, permissions), `service.ts` (rules and SQL) and `schemas.ts`.

> Section numbers such as 8.2 or 9.3 are the same in every roadmap file, so "see 9.3" always means the same text.
> `CSn` marks a common-sense rule; the list is in `00_START_HERE.md`. Roles: Ow owner, Of office, In instructor, Le learner, Pa parent.

## Steps

| Step | Hours | Build | Needs from others | Done when |
|---|---|---|---|---|
| BE2-1 | 0–2 | Sign-in, exactly as named in "Pieces every lane relies on" (`00_START_HERE.md`): `lib/jwt.ts`, `lib/password.ts` (bcryptjs), `middleware/auth.ts` (re-reads the user row on every request), `POST /auth/login`, `GET /auth/me`. Export an empty router from each of your modules so BE1 can wire `app.ts`. | DB-2, DB-3, BE1-1 | Good login, wrong password (401 `BAD_CREDENTIALS`), wrong role (403) all behave (CP1) |
| BE2-2 | 2–3.5 | `scheduling/availability.ts`: the pure free-slots function (9.2) and `GET /availability` | DB-4 | Tier 1 test U1 |
| BE2-3 | 3.5–6 | `bookLesson` (9.3): three reservations per lesson, learner clash (CS1), pick-up gap (CS2), insured vehicle (CS3), extra lesson with its bill. Export the "free instructor" and "free vehicle" queries; BE1 needs the vehicle one. | DB-5 (invoice lines), BE1-1 (`notify`) | Tier 1 tests A5, A6, A25, A26 |
| BE2-4 | 6–7.5 | Cancel and move (9.4, 9.5), including the rules for a flagged lesson | — | Tier 1 tests U2, A7, A8 (CP2) |
| BE2-5 | 7.5–8.5 | Trial booking, `GET /calendar`, `GET /lessons`, `GET /instructors` | — | A trial lesson shows in the calendar feed |
| BE2-6 | 8.5–11 | The unavailability routine (9.7): breakdown first, then garage visit, then sick instructor; back in service; delete an absence or a planned garage visit; `GET /reschedule-queue` | — | Tier 1 test A16 |
| BE2-7 | 11–13 | Fleet records: vehicle list and detail, add and edit a vehicle (CS12), insurance end date (CS3), papers, services, fuel | — | Detail data comes back for a seeded vehicle (CP3 needs BE2-6) |
| BE2-8 | 13–14 | Fines and tracing (9.10) | — | A fine during a lesson names both people; one between lessons names the instructor who last had the car |
| BE2-9 | 14–15.5 | Reminder job (9.9) started from `server.ts`, and `lib/mailer.ts` with Nodemailer, used only when `SMTP_HOST` is set | BE1-1 | Running the job twice creates one notice |
| BE2-10 | 15.5–17.5 | Bills, lines, payments with the one-time `clientRef` (CS8), dues with the next test date (CS6), read access for a paying parent (CS13) (9.11) | DB-5 | Tier 1 tests A20, A29 (CP4) |
| BE2-11 | 17.5–18 | `PUT /settings/:key` with each key validated (CS11); add and edit an instructor (CS12) | — | A changed extra-lesson price is charged on the next extra lesson |
| BE2-12 | 18–19 | Printable bill page (HTML): school fee, CGST 9%, SGST 9% and government fees as separate lines, SAC 999294 | — | The page opens from the bills screen |
| BE2-13 | 19–21 | Frontend: O7 Fleet screens under `frontend/src/pages/office/`, using FE's UI kit and layouts | FE-2 | Add fuel, add a fine, mark back in service from the screen (CP5) |
| BE2-14 | 21–24 | Tier 2 tests for your modules, rehearsal | — | — |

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

### 8.3 Scheduling

| Route | Who | Input | Success | Errors | T |
|---|---|---|---|---|---|
| `GET /availability?enrolmentId=&date=&pickup=` | Le self, Of Ow | — | 200 `{ date, minutes, slots: [ startsAt ] }` | 400 | |
| `GET /availability?vehicleType=&womanInstructor=&date=` | Of Ow | for trials | same | 400 | |
| `GET /calendar?date=` | Of Ow | — | 200 `{ lessons, tests, absences, unavailability }` | — | |
| `GET /lessons?from=&to=&learnerId=&instructorId=` | Of Ow all, In own, Le own | — | 200 list | 403 | |
| `POST /lessons` | Le self, Of Ow | `{ enrolmentId, startsAt, pickup?, confirmExtra? }` | 201 lesson | 400 `OUTSIDE_HOURS`, 400 `IN_THE_PAST`, 409 `SLOT_UNAVAILABLE { alternatives }`, 409 `LEARNER_BUSY`, 409 `EXTRA_LESSON_NEEDS_CONFIRMATION { pricePaise }` | T |
| `POST /lessons/:id/move` | Le self, Of Ow | `{ startsAt }` | 200 lesson | 409 `SLOT_UNAVAILABLE`, 409 `LEARNER_BUSY`, 409 `TOO_LATE_TO_MOVE` (never for a flagged lesson), 409 `LESSON_NOT_BOOKED` | T |
| `POST /lessons/:id/cancel` | Le self, Of Ow | — | 200 `{ status, counted }` | 409 `LESSON_NOT_BOOKED` | T |
| `POST /instructors/:id/absences` | Of Ow | `{ startsAt, endsAt, reason? }` | 201 `{ absence, moved, needsReschedule }` | 400 | T per lesson |
| `DELETE /instructors/:id/absences/:absenceId` | Of Ow | — | 204 | 404 | |
| `GET /reschedule-queue` | Of Ow | — | 200 lessons and tests flagged for a new time | — | |

### 8.6 Fleet

| Route | Who | Input | Success | Errors | T |
|---|---|---|---|---|---|
| `GET /vehicles` | Of Ow In | — | 200 list with status, next service date, insurance end date, lessons booked after it, nearest paper expiry | — | |
| `GET /vehicles/:id` | Of Ow | — | 200 papers, services, fuel, breakdowns, fines, cost totals | — | |
| `POST /vehicles`, `PATCH /vehicles/:id` | Of Ow | `{ label, plate, vehicleType, nextServiceDueOn?, insuranceExpiresOn?, isActive? }` | 201; 200 on edit | 409 `PLATE_IN_USE` | |
| `POST /vehicles/:id/papers` | Of Ow | `{ title, expiresOn? }` | 201 | 400 | |
| `POST /vehicle-papers/:id/file` | Of Ow | raw file body, `?filename=` | 201 | 400 `FILE_TYPE`, 413 | T |
| `POST /vehicles/:id/services` | Of Ow | `{ serviceDate, description, costPaise, nextServiceDueOn? }` | 201 | 400 | T |
| `POST /vehicles/:id/fuel` | Of Ow | `{ fuelDate, costPaise, note? }` | 201 | 400 | |
| `POST /vehicles/:id/breakdowns` | In Of Ow | `{ note? }` | 201 `{ unavailability, moved, needsReschedule }` | 409 `ALREADY_UNAVAILABLE` | T per lesson |
| `POST /vehicles/:id/garage` | Of Ow | `{ startsAt, endsAt, note? }` | 201 same shape | 400 | T per lesson |
| `POST /vehicles/:id/restore` | Of Ow | — | 200 | 409 `NOT_UNAVAILABLE` | T |
| `DELETE /vehicle-unavailability/:id` | Of Ow | a garage visit that has not started | 204 | 409 `ALREADY_STARTED` | T |
| `POST /fines` | Of Ow | `{ vehicleId, offenceAt, description, amountPaise }` | 201 `{ fine, trace }`; `trace.basis` is `lesson`, `test` or `between_lessons`, or missing when not traced | 400 | T |
| `PATCH /fines/:id` | Of Ow | `{ instructorId?, learnerId? }` | 200 | 400 | |
| `GET /fines` | Of Ow | — | 200 list | — | |

### 8.7 Finance and reports

| Route | Who | Input | Success | Errors | T |
|---|---|---|---|---|---|
| `GET /invoices?learnerId=` | Of Ow, Le self, Pa paying | — | 200 list with totals and balance | 403 | |
| `GET /invoices/:id` | Of Ow, Le self, Pa paying | — | 200 `{ lines, totals: { schoolPaise, gstPaise, governmentPaise, totalPaise, paidPaise, balancePaise }, payments }` | 403 | |
| `POST /invoices/:id/lines` | Of Ow | `{ category: "licence_service" or "government_fee", description, amountPaise }` | 201 | 400 | T |
| `GET /invoices/:id/print` | Of Ow, Le self, Pa paying | — | 200 `text/html` | 403 | |
| `POST /payments` | Of Ow | `{ invoiceId, amountPaise, method: "cash" or "card" or "upi", reference?, clientRef }` | 201 `{ payment, balancePaise }`; a repeated `clientRef` gives 200 with the first payment | 409 `EXCEEDS_BALANCE { balancePaise }` | T |
| `GET /dues` | Of Ow | — | 200 `[ { learner, billedPaise, paidPaise, balancePaise, nextTestAt } ]`, largest first | — | |
| `GET /reports/owner?period=today or week or month` | Ow | — | 200 report, below | 403 | |
| `GET /reports/owner.csv?period=` | Ow | — | 200 `text/csv`, totals only | 403 | |

The print page and the CSV are fetched by Axios with the token and then shown or saved by the browser, because a plain link cannot send the token.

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

### 9.2 Free slots (pure function, unit tested)

```text
freeSlots(day, minutes, vehicleType, womanInstructor, pickup, learnerId, data, now):
  g = pickup_gap_minutes if pickup else 0                             # CS2
  for m = open; m + minutes <= close; m += slot_step_minutes:         # 06:00 … last start that still ends by 20:00
    s = instant(day, m); e = s + minutes
    skip if s <= now
    skip if the learner already has a reservation overlapping [s, e)  # CS1
    hold = [s − g, e + g)                                             # what the instructor and the car are held for
    I = active instructors
          whose working window contains [m, m + minutes]
          and (not womanInstructor or is_woman)
          and with no absence overlapping [s, e)
          and with no reservation overlapping hold
    V = active vehicles of vehicleType
          whose insurance has not ended before day                    # CS3
          with no unavailability overlapping [s, e)                   # an open breakdown has no end
          and with no reservation overlapping hold
    if I and V are both non-empty: emit s
```

Working window: morning shift, evening shift, or the whole day for an instructor who works both. A lesson that crosses 13:00 needs an instructor who works both.

Other pick-up lessons are already stored wider, so one plain overlap test covers both sides. A vehicle with no insurance date on file is not blocked; the fleet screen shows it as a warning.

This answers "what is free". It never confirms a booking. Only 9.3 does.

No slot that day: the screen says so and offers the next day.

### 9.3 Booking when many people book at once

```text
bookLesson(actor, enrolmentId, startsAt, pickup, confirmExtra):
  now = clock.now()
  read enrolment and course                       # trial: no enrolment; minutes from the vehicle type
  endsAt = startsAt + course.lesson_minutes
  g = pickup_gap_minutes if pickup else 0          # CS2
  400 IN_THE_PAST    if startsAt <= now
  400 OUTSIDE_HOURS  if istMinutes(startsAt) < open or istMinutes(endsAt) > close
                     or startsAt is not on the slot grid

  repeat up to 3 times:
    BEGIN
      lock the enrolment row FOR UPDATE           # one learner's bookings run one at a time (trial: lock the enquiry row)
      counted = lessons completed, no_show or cancelled_late;  booked = lessons booked
      if counted + booked >= lessons_purchased + extra_lessons:
          if not confirmExtra: ROLLBACK; 409 EXTRA_LESSON_NEEDS_CONFIRMATION { pricePaise }
          kind = extra;  extra_lessons += 1;  create the bill (9.11)
      409 LEARNER_BUSY if the learner has a reservation overlapping [startsAt, endsAt)        # CS1
      i = pick a free instructor   FOR UPDATE SKIP LOCKED      # free for [startsAt − g, endsAt + g)
      v = pick a free vehicle      FOR UPDATE SKIP LOCKED
      if either is missing: ROLLBACK; wait 50–150 ms; try again
      in a new statement, check again that i and v have no overlapping reservation
      if they do: ROLLBACK; try again
      insert the lesson; insert three reservations:
          instructor i and vehicle v for [startsAt − g, endsAt + g);  the learner for [startsAt, endsAt)
          database error 23P01: ROLLBACK; try again
      insert notices
    COMMIT
    return the lesson

  409 SLOT_UNAVAILABLE { alternatives: the next 5 free starts, same day first }
```

The alternatives are worked out fresh at that moment. If the slot is in fact still free, it is offered again.

Why `SKIP LOCKED`: when 15 learners press 07:00 together, each transaction takes a different free instructor instead of all queueing for the first one. Why the exclusion constraint still matters: it is the only check that sees every other committed booking, so it has the last word. I ran the constraint; I did not run this loop.

Picking the instructor (the vehicle query has the same shape, with `vehicle_unavailability` in place of absences). The named parameters are for reading; `pg` takes `$1`, `$2` and so on. This query was not run.

```sql
SELECT i.id
FROM instructors i
WHERE i.is_active
  AND (NOT $woman OR i.is_woman)
  AND ( (i.works_morning AND i.works_evening)
     OR (i.works_morning AND $startMin >= $morningStart AND $endMin <= $morningEnd)
     OR (i.works_evening AND $startMin >= $eveningStart AND $endMin <= $eveningEnd) )
  AND NOT EXISTS (SELECT 1 FROM instructor_absences a
                  WHERE a.instructor_id = i.id AND a.starts_at < $end AND a.ends_at > $start)
  AND NOT EXISTS (SELECT 1 FROM reservations r
                  WHERE r.instructor_id = i.id AND r.during && tstzrange($holdStart, $holdEnd, '[)'))
ORDER BY (SELECT count(*) FROM reservations r
          WHERE r.instructor_id = i.id AND r.during && tstzrange($dayStart, $dayEnd, '[)')), i.id
LIMIT 1
FOR UPDATE OF i SKIP LOCKED;
```

`$holdStart` and `$holdEnd` are the lesson times, widened by the travel gap when there is a pick-up. The vehicle query also needs `insurance_expires_on IS NULL OR insurance_expires_on >= $lessonDate` (CS3).

Order of choice. Instructor: the one with the fewest bookings that day, then lowest id, so the morning is spread across instructors. Vehicle: the one this learner has driven most, then lowest id, so that "the car they practised in" (R4.4) means something.

No safe match: nothing is saved, the learner keeps what they typed, and gets other times.

### 9.4 Cancelling, and the 3-hour rule

```text
cancelLesson(actor, lessonId):
  now = clock.now()
  BEGIN
    lock the enrolment row, then the lesson row
    409 LESSON_NOT_BOOKED unless status = booked
    if actor is the learner, the lesson is not flagged needs_reschedule,
       and (starts_at − now) < 3 hours:                       status = cancelled_late     # counts
    else:                                                     status = cancelled          # does not count
    cancelled_by = learner or school;  cancelled_at = now;  needs_reschedule = false
    delete the lesson's reservations                                                      # frees the instructor and the car
    delete unread reminder notices for this lesson
    notify the instructor; notify the learner if the school cancelled
  COMMIT
```

Lesson at 10:00. Cancel at 07:00: exactly 3 hours, does not count. Cancel at 07:01: counts. A cancellation by the office never counts, at any time. A late-cancelled lesson has no minutes taught, so it pays the instructor nothing. A lesson flagged `needs_reschedule` never counts, whoever cancels it and however late: the school could not deliver it. An extra lesson cancelled in time stays paid for and can be booked again.

### 9.5 Moving

```text
moveLesson(actor, lessonId, newStart):
  validate newStart as in 9.3
  if actor is the learner, the lesson is not flagged needs_reschedule,
     and (current starts_at − now) < 3 hours: 409 TOO_LATE_TO_MOVE
  repeat up to 3 times:
    BEGIN
      lock the enrolment row, then the lesson row;  409 unless booked
      delete the lesson's reservations                       # visible only inside this transaction
      pick instructor and vehicle as in 9.3, preferring the current ones
      if either is missing: ROLLBACK; try again              # ROLLBACK puts the old reservations back
      update the lesson; needs_reschedule = false; insert its three reservations     (23P01: ROLLBACK; try again)
      delete unread reminder notices for this lesson; notify learner and instructors
    COMMIT
  409 SLOT_UNAVAILABLE { alternatives }                      # the original booking is untouched
```

`TOO_LATE_TO_MOVE` is my choice, because the PDF says nothing about late moves (defaults table in `00_START_HERE.md`). Without it, a learner could move instead of cancel and dodge the 3-hour rule. The office can move at any time. So can the learner when the lesson is flagged `needs_reschedule`, because that is exactly what the notice asks them to do.

### 9.7 Broken car, garage visit, sick instructor

One routine for all three (R5.4, C2).

```text
reportUnavailable(kind, resource, from, until, actor):
      # breakdown: from = now, no end.  garage, absence: the given window.
  BEGIN
    lock the vehicle or instructor row FOR UPDATE              # no new booking can slip in
    breakdown: 409 ALREADY_UNAVAILABLE if one is already open
    insert the vehicle_unavailability or instructor_absences row
    breakdown: notify every office and owner user
  COMMIT

  affected = booked lessons on that resource overlapping [from, until), earliest first
             (for a vehicle, also scheduled driving tests using it)

  for each one, in its own transaction:
    BEGIN
      lock the enrolment row and the lesson row;  skip if it is no longer booked on that resource
      r = a free, insured vehicle of the same type for the time the lesson holds   (9.3 query, SKIP LOCKED)
          or a free instructor meeting the same shift and woman-instructor rules
          for a test: the next free car in the learner's practice ranking
      if r:
          swap that one reservation;  update the lesson          (23P01: treat as not found)
          notify the learner ("Your 6:30 lesson is now in Car 3") and the instructor
          add to moved
      else:
          needs_reschedule = true
          notify the learner ("Car 7 is unavailable for your 6:30 lesson. Please choose a new time.") and the office
          add to needsReschedule
    COMMIT

  return { moved, needsReschedule }
```

Earliest first means the learner already waiting gets the first free car. This is a simple first-fit. It does not look for the best overall timetable and the demo should not claim it does.

Deleting an absence, or a garage visit that has not started, clears flags the same way and leaves any lesson whose other resource is still unavailable.

No safe match: the lesson stays booked with the flag, shows on the office calendar and in the reschedule queue with the learner's phone number. The learner or the office moves it (9.5) or the office cancels it, which never counts against the course.

```text
restoreVehicle(vehicleId):
  lock the vehicle row;  409 NOT_UNAVAILABLE if nothing is open
  set ends_at = now on the open row
  clear needs_reschedule on this vehicle's booked lessons and scheduled tests that start from now on,
      except a lesson whose instructor is absent at that time
```

### 9.9 Reminders without duplicates

Runs once when the server starts and every 5 minutes after.

```text
runReminders(now):
  today = istDate(now)
  1. each booked lesson, not flagged needs_reschedule, with istDate(starts_at) = today + 1, whose learner has a login:
        insert notice for the learner, dedupe_key = "lesson:<id>:<starts_at>"   ON CONFLICT DO NOTHING
        if a row was really inserted and SMTP_HOST is set: after commit, send the email; store sent or failed
  2. each vehicle paper expiring within vehicle_reminder_days:
        notice to each office user, dedupe_key = "paper:<id>:<expires_on>"
  3. each vehicle with next_service_due_on within vehicle_reminder_days:
        dedupe_key = "service:<vehicle_id>:<date>"
  4. each licence expiring within licence_reminder_days with no passed test:
        notice to each office user and to the learner, dedupe_key = "licence:<id>"
```

The unique index on `(user_id, dedupe_key)` makes a second run a no-op. A moved lesson gets a new key, and 9.4 and 9.5 remove the unread old notice.

Limits to say out loud: on Render's free tier the server sleeps, so a reminder is created when the server next wakes, which can be late. Email is not sent there at all.

### 9.10 Tracing a fine

```text
traceFine(vehicleId, offenceAt):
  L = lessons on that vehicle, booked or completed, with starts_at <= offenceAt < ends_at
  T = driving tests on that vehicle with starts_at <= offenceAt < ends_at
  one match:  lesson → its instructor and learner, basis "lesson"
              test   → its learner, basis "test"
              traced_by = system
  no match:   P = the last lesson on that vehicle that ended before offenceAt, same Pune date
              N = the first lesson on that vehicle that starts after offenceAt, same Pune date
              P exists:  instructor of P, basis "between_lessons", traced_by = system      # CS7
              only N:    instructor of N, basis "between_lessons", traced_by = system
              neither:   traced_by = none
```

Two matches cannot exist: the vehicle constraint forbids them.

Limits: this uses the booked times. During a lesson it shows both people in the car and does not know which one was steering. A "between lessons" result is a best guess from the timetable, which is why it is labelled. The office can change any result with `PATCH /fines/:id`; the basis then becomes "manual".

### 9.11 Money

```text
splitInclusive(grossPaise, rateBp):
  taxable = floor( (gross × 10000 + (10000 + rateBp) / 2) / (10000 + rateBp) )
  gst     = gross − taxable                         # the two always add back to gross
```

At 18% (computed, in paise):

| Price | School fee line | GST line |
|---|---:|---:|
| ₹3,500 | 296,610 | 53,390 |
| ₹7,500 | 635,593 | 114,407 |
| ₹10,500 | 889,831 | 160,169 |
| ₹700 | 59,322 | 10,678 |
| ₹450 | 38,136 | 6,864 |

```text
bill at enrolment:   line course_fee (Refresher: line refresher, gross = lessons × ₹700) + line gst
                     + one government_fee line per amount the office typed, with no GST added
bill for an extra lesson:   a new bill with line extra_lesson + line gst
licence service:     office adds line licence_service + line gst to a bill

recordPayment(invoiceId, amount, method, clientRef):
  BEGIN
    lock the invoice row
    if a payment with this clientRef exists: COMMIT; return it          # CS8: the same click twice
    balance = sum(lines) − sum(payments)
    409 EXCEEDS_BALANCE if amount > balance
    insert the payment with received_at = now
  COMMIT;  return the new balance

pay for one lesson = floor( (actual_minutes × pay_rate_paise + 30) / 60 )     # rounded to the nearest paisa
```

On the printed bill the GST amount is shown as CGST 9% and SGST 9%, half each (an odd paisa goes to SGST), with SAC 999294.

₹10,500 bill: ₹5,250 by UPI leaves ₹5,250. ₹5,250 by card leaves ₹0. Both payments stay visible with method and time.

Whether government fees sit inside the ₹10,500 or on top of it is not in the PDF. The plan puts them on top, as typed by the office. That is an accounting question for the school.
