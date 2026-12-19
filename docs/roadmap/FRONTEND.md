# Roadmap — FE (frontend)

You own `frontend/`. Give this file and `AGENTS.md` to your AI agent. Work the steps in order.

> Section numbers such as 8.2 or 9.3 are the same in every roadmap file, so "see 9.3" always means the same text.
> `CSn` marks a common-sense rule; the list is in `00_START_HERE.md`. Roles: Ow owner, Of office, In instructor, Le learner, Pa parent.

## Steps

| Step | Hours | Build | Needs from others | Done when |
|---|---|---|---|---|
| FE-1 | 0–2 | App shell. Routes for the five role homes with React Router. Axios client that adds the token and signs out on 401. `AuthProvider`, `RequireRole`. Login page with React Hook Form. `StaffLayout` (sidebar, laptop) and `MobileLayout` (bottom tabs, phone). Each role lands on its own home. | BE2-1 for the real login | The login page signs in against the API and lands on the right home (CP1) |
| FE-2 | 2–3 | UI kit: Button, Field, Select, Modal, Table, Badge, Toast, Spinner, Empty. `lib/format.ts` (rupees from paise, Pune dates and times). `lib/forms.ts` (put each server field error on its field). Tell BE2 and DB when it is merged; their screens use it. | — | The login page uses the kit |
| FE-3 | 3–4.5 | O2 Enquiries: list with overdue follow-ups first, new enquiry form, prompt when the phone is already on file, follow-up date, book-trial dialog, close | BE1-4, BE2-5 | An enquiry is created from the screen |
| FE-4 | 4.5–5.5 | O4 Enrol: course, date of birth with age shown and the under-18 confirmation, pick-up, woman instructor, learner email, optional parent, optional government fee lines; shows the logins once | BE1-7 | Enrol from an enquiry with nothing retyped |
| FE-5 | 5.5–7 | L1 Home and L2 Lessons: pick a day, free times, confirm; move; cancel with the late warning; extra-lesson price before confirming; alternatives when the slot has gone | BE2-2, BE2-3, BE2-4 | A learner books and cancels in a 360 px wide window (CP2) |
| FE-6 | 7–9 | O1 Today: day calendar, instructors and vehicles as rows, 06:00–20:00 across; lessons, test-day cars, absences, garage and breakdown blocks, flagged lessons; click to move or cancel | BE2-5 | A seeded day shows correctly |
| FE-7 | 9–11 | I1 My day, I2 Lesson (progress on top; complete with minutes, skills, ratings, note; or "Did not come"), I3 any learner's progress, I4 Report breakdown | BE1-8, BE2-6 | An instructor completes a lesson on a phone-sized window |
| FE-8 | 11–11.5 | Notification bell on every signed-in screen, polling every 15 seconds; list; mark read | BE1-10 | An alert appears without a refresh |
| FE-9 | 11.5–12 | O5 Instructors: shifts, mark sick or on leave, result lists (moved, needs a new time) | BE2-6 | Marking sick shows both lists (CP3) |
| FE-10 | 12–14 | O6 Licences: stage of every learner, expiring soon, ready-for-test list, add licence, book or move or call off a test with the unpaid balance shown, record outcome, needs new test date | BE1-9, BE1-12, BE1-13, BE1-14 | Office books a test and records an outcome |
| FE-11 | 14–16.5 | L3 Progress, L4 Practice test, L5 Documents and signature (canvas with pointer events: clear, redraw, confirm), L6 Licence dates | BE1-6, BE1-7, BE1-8, BE1-9, BE1-12 | A learner signs with a finger on a real phone |
| FE-12 | 16.5–17 | P1 Parent: progress; bills and balance for a paying parent | BE1-8, BE1-11, BE2-10 | A parent sees progress and nothing else (CP4) |
| FE-13 | 17–18.5 | O3 Find a learner and the learner page: profile, history, documents, courses with countdown, progress, licence, bills, add a further course, new temporary password | BE1-5, BE1-15 | Search by name, phone and code; history opens |
| FE-14 | 18.5–20 | O8 Bills: bill with separate lines, record payment (send a fresh `clientRef` per submission), print, who owes | BE2-10, BE2-12 | Print preview shows school fee, CGST, SGST and government fees apart |
| FE-15 | 20–21 | L7 Bills and L8 Review | BE2-10, BE1-14 | A learner sees the balance and leaves a review after a pass (CP5) |
| FE-16 | 21–24 | Manual checks M1 to M6 (`00_START_HERE.md`), fixes, rehearsal | — | Each check marked passed, failed or untested |

Screens you do not build: O7 Fleet (BE2-13), W1 Owner dashboard (DB-12), W2 Settings, S1 My account and the instructor form on O5 (DB-13). Add their routes to `App.tsx` when their owners ask.

## How to work before an endpoint exists

Write one typed function per API call in `src/api/` (for example `src/api/lessons.ts`). While the route still answers 501, have the function return sample data in the documented shape. When the route is merged, delete the sample and call the API. Screens never call Axios directly.

Files travel as the raw request body with their content type; the file name goes in the query string. Bills and CSV are fetched with Axios (so the token is sent) and then shown or saved by the browser.

### 7.2 Screens

Staff screens are built for a laptop. Instructor, learner and parent screens are built for a phone first: one column, bottom tabs, large touch targets, usable at 360 px wide.

| Code | Route | Screen | Main actions |
|---|---|---|---|
| — | `/login` | Sign in | Sends each role to its home |
| O1 | `/office` | Today: day calendar | Instructors and vehicles as rows, 06:00–20:00 across. Shows lessons, test-day cars, absences, garage and breakdown blocks, and lessons flagged for a new time. Click a lesson to move or cancel. |
| O2 | `/office/enquiries` | Enquiries | Open ones, overdue follow-ups first. New enquiry, with a prompt when the phone is already on file. Follow-up date. Book trial. Enrol. Close. |
| O3 | `/office/learners`, `/office/learners/:id` | Find a learner; learner page | Search by name, phone, code. Profile, history, documents, courses with countdown, progress, licence, bills. Add a further course. New temporary password. |
| O4 | `/office/enrol/:enquiryId` | Enrol | Course, date of birth with age shown, pick-up, woman instructor, learner email, optional parent, optional government fee lines. Shows the logins once. |
| O5 | `/office/instructors` | Instructors | Shifts. Mark sick or on leave. Result list: moved, needs a new time. Owner: add or edit an instructor. |
| O6 | `/office/licences` | Licences | Stage of every learner. Expiring soon. Ready-for-test list. Add licence. Book or move test, with the unpaid balance shown. Record outcome. Needs new test date. |
| O7 | `/office/fleet`, `/office/fleet/:id` | Fleet | Status of each vehicle, what falls due, lessons booked after insurance ends. Add or edit a vehicle. Papers, services, fuel. Report breakdown, garage visit, back in service. Fines. |
| O8 | `/office/billing`, `/office/billing/:invoiceId` | Bills | Bill with separated lines. Record payment. Print. Who owes. |
| W1 | `/owner` | Owner dashboard | Today / week / month. Income by source and by course. Collected by method. Owed. Cost and breakdowns per vehicle. First-try pass rate. Enquiry conversion. Instructor hours and pay. Download CSV. Print. |
| W2 | `/owner/settings` | Settings | Edit prices, GST rate, shift hours, gaps, pass mark, lead times |
| I1 | `/instructor` | My day | Lessons in time order with learner name, phone, vehicle, pick-up address |
| I2 | `/instructor/lessons/:id` | Lesson | Learner's progress at the top. Complete: minutes, skills, ratings, note. Or "Did not come". |
| I3 | `/instructor/learners` | Any learner's progress | Search, then the same progress card |
| I4 | `/instructor/breakdown` | Report breakdown | Vehicle (defaults to the current lesson's), note, one button |
| L1 | `/learner` | Home | Next lesson, lessons left, notices, "sign your form" prompt |
| L2 | `/learner/lessons` | Book, move, cancel | Pick a day, see free times, confirm. Warns before a late cancellation. Shows the price before an extra lesson. |
| L3 | `/learner/progress` | My progress | Skills and notes |
| L4 | `/learner/practice` | Practice test | Take a test, see the result, past scores |
| L5 | `/learner/documents` | Documents and form | Upload ID, address proof, photo. Read and sign the enrolment form. |
| L6 | `/learner/licence` | Licence dates | Issue date, earliest test date, expiry, test booking, result |
| L7 | `/learner/bills` | Bills | Bills, payments, balance, print |
| L8 | `/learner/review` | Review | Stars and a comment, after a pass |
| P1 | `/parent` | Progress | Lessons used and left, skills, latest notes for each linked learner. Bills and balance for a paying parent. |
| S1 | `/account` | My account | Change password. Every role. |

The notification bell is on every signed-in screen.

### 7.3 What every form does

- Button shows a busy state and cannot be pressed twice.
- Success shows a short confirmation and moves on.
- A 400 puts each message under its field. Other errors show the server's sentence at the top.
- The entered data stays on screen after any error.
- When a slot was taken a moment ago, the form stays filled and shows the alternative times from the server.

### 7.4 Journeys

**A. Enquiry to signed enrolment (scene 1).** Office opens O2 and adds the enquiry. If the phone is already on file, the screen offers that person. A follow-up date is set. Office books a trial from the same row. After the trial, presses Enrol; O4 opens already filled. Office picks the course, adds the father as parent, saves. The screen shows the learner's and the father's logins. The learner signs in on a phone, sees the prompt on L1, uploads documents and signs on L5.

**B. Booking at 7 AM when the slot goes (scene 2).** Learner opens L2, picks tomorrow, taps 07:00. If someone took the last instructor or car a moment before, the server answers 409 with the nearest free times. The screen keeps the choice of day and shows those times.

**C. Car 7 will not start (scene 5).** Instructor presses I4. Office and owner bells show the alert within 15 seconds. O7 shows two lists: lessons moved to another car, and lessons with no free car. Each row shows the learner's name and phone so the office can call the one waiting at the gate. Every affected learner also gets a notice. Lessons with no car stay flagged on O1 until moved or cancelled by the office; a cancellation by the office never counts against the course. When the car is fixed, office presses "Back in service".

**D. Substitute instructor (scene 3).** Office marks the regular instructor on leave on O5. Lesson 12 moves to a free instructor. That instructor opens I2 and sees: steering 3, reverse parking 1, hill start 1, and the last notes. After the lesson they rate and save. The count goes from 11 to 12.

**E. Parent (scene 3).** The father signs in and sees P1. He has no other screens.

**F. Test day (scene 4).** Office opens O6. A learner on day 29 cannot be booked; the screen shows the earliest date. On day 30 the booking is accepted and the most-practised car is proposed. The dialog shows the learner's unpaid balance. If that car is busy the screen lists the next cars by practice time. After the test the office records the outcome. Fail: the learner is told, appears under "needs new test date", and can book extra lessons. Pass: the learner gets a review request and the list of other courses.

**G. Month end (scene 6).** Office records the second ₹5,250 on O8 and prints the bill. Owner opens W1, switches to "this month", sees the money move from owed to collected, downloads the CSV.

## The API you call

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
