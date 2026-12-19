# FirstGear

![FirstGear](frontend/public/firstgear.svg)

FirstGear runs a driving school in Pune. Office staff can take an enquiry, book a trial, enrol the learner and collect fees. Instructors record lessons and skills. Learners manage their bookings, documents and licence dates. Parents can follow linked learners, and owners can check school finances and vehicle costs.

**[Open the local app](http://127.0.0.1:5173/) · [Check API health](http://127.0.0.1:4000/health) · [Set up a fresh checkout](#set-up-a-fresh-checkout)**

## Sign in to a seeded school

Select a role on the sign-in screen to fill in its email, or enter one from the table. Use the initial password set in `DEMO_PASSWORD` **when the database was seeded**. Changing the environment variable later does not change existing passwords. Open the account menu to change your own password or sign out.

| Role | Seeded email | Where to start |
| --- | --- | --- |
| Owner | `owner@firstgear.demo` | Dashboard, reports, pricing, school hours and staff management |
| Office | `office@firstgear.demo` | Day schedule, enquiries, learners, instructors, licences, fleet and bills |
| Instructor | `instructor1@firstgear.demo` | My day, attendance, skill ratings, learner progress and breakdowns |
| Learner | `learner@firstgear.demo` | Next lesson, bookings, progress, practice tests and the unsigned form under **More** |
| Parent | `parent@firstgear.demo` | Read-only progress for Ananya Patil and her bills as a paying parent |

The owner can also use the office screens. A parent sees bills only for a linked learner whose course they pay for. For two roles at once, use separate browser profiles or a private window. Tabs in one profile share a sign-in.

## Try the workflows

The seed uses fictional records and the school’s current date in **Asia/Kolkata**. Changes to the database persist after a refresh. The examples below describe a fresh seed.

| Workflow | What to try |
| --- | --- |
| Enquiry and enrolment | In **Enquiries**, check Kabir Singh’s overdue follow-up, book Dev Nair’s trial, or open **Trial booked** and enrol Riya Kapoor. New learner and parent passwords appear once. Save them before leaving the confirmation screen. |
| Lessons and progress | Ananya starts with 11 of 20 lessons used. Open her 9:45 am lesson as Instructor 1 after its start time. Record the minutes, ratings and note, then check the updated count as her parent. |
| Booking conflict | Open the same free time for two learners in separate browser sessions. If the last slot goes, the second booking keeps the selected day and offers alternatives. Pick-up bookings reserve extra travel time for the instructor and vehicle. |
| Documents and practice | As the learner, open **More → Documents and form**. Upload a JPEG, PNG or PDF up to 2 MB, then draw and confirm the signature. Take a practice test and revisit the results after refreshing. Seeded attachments are labelled training samples. |
| Licence and review | In **Licences**, check Neha Kulkarni’s earliest test date. Her licence is 29 days old on seed day. Compare test cars by practice time and availability. Sign in as `learner16@firstgear.demo` to review a passed course. |
| Fleet disruption | Report a breakdown for Car 7. In **Fleet**, check which lessons moved and which need a new time. The day schedule also shows instructor absences, test vehicles and garage visits. |
| Billing and reports | In **Bills → Who owes**, find Rohan More’s ₹5,250 balance. Record a payment, print the bill and check the owner’s collections and outstanding balance. The dashboard supports today, week and month, CSV export and printing. |

Payments record money received by the school. FirstGear does not process card or UPI transfers. Licence results and enquiries received by WhatsApp are entered by staff. Practice questions are examples for the school.

## Set up a fresh checkout

Use **Node.js 22.12 or later in the 22.x series**, npm and **PostgreSQL 18** with the `btree_gist` extension available. Run the commands from the repository root. Preserve any existing local environment files.

### 1. Install dependencies and configure the application

```sh
npm ci --prefix backend
npm ci --prefix frontend
test -f .env || cp .env.example .env
test -f frontend/.env.local || cp frontend/.env.example frontend/.env.local
```

Create an empty development database and a **separate disposable test database**. The example below assumes the PostgreSQL login role `firstgear` already exists and the current PostgreSQL administrator can create databases.

```sh
createdb --owner=firstgear firstgear
createdb --owner=firstgear firstgear_test
```

Set these values in the root `.env` file. See the [backend environment template](.env.example) for the full list.

| Variable | Local configuration |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string for `firstgear`, using your actual host, port, role and password |
| `TEST_DATABASE_URL` | Local connection string ending in `/firstgear_test`. The tests recreate its public schema. |
| `JWT_SECRET` | A private random value, distinct from the demo password |
| `DEMO_PASSWORD` | Initial password for the seeded users |
| `PORT` | `4000` |
| `FRONTEND_URL` | `http://127.0.0.1:5173`. To allow both local hostnames, use `http://127.0.0.1:5173,http://localhost:5173`. |
| `DATABASE_SSL` | `false` for a local PostgreSQL server |
| `SMTP_HOST` | Leave empty for in-app notices only. Configure the other SMTP variables to send reminder emails. |

For a database-backed development session, use these values in `frontend/.env.local` using the [frontend template](frontend/.env.example). Vite exposes `VITE_` values to the browser. Keep passwords and tokens out of this file.

```dotenv
VITE_API_URL=http://127.0.0.1:4000/api
VITE_SAMPLE_DATA=false
VITE_SEEDED_ACCOUNTS=true
```

The seeded account buttons only fill in emails during development. For an optional in-memory UI preview, set `VITE_SAMPLE_DATA=true` and use **Try a demo account**. Those sessions show a **Sample** badge and lose changes on reload. A failed database request never silently switches to sample data. Restart Vite after changing the environment.

### 2. Migrate and seed

```sh
npm run migrate --prefix backend
npm run seed --prefix backend
```

The migration runner applies pending files in [database/migrations](database/migrations). The [seed](backend/src/db/seed.ts) runs in a transaction and skips a database that already has users. A fresh seed contains 30 users, 22 learner records, 10 instructors, 18 vehicles, 105 lessons, 40 practice questions and 19 invoices. Some learners are still at the enquiry stage.

For a repeatable rehearsal, use the following **instead of the normal seed** on an empty database. The clock starts at the requested moment and continues advancing. Restart the API after setting the clock.

```sh
npm run seed --prefix backend -- --demo-now=2026-12-21T06:10:00+05:30
```

For that rehearsal, the 7 am booking race and fleet inspection fall on the first day. With a normal seed at or after 7 am, they fall on the following day. The [expected report totals](backend/src/db/seeds/expected.ts) apply to the Monday rehearsal before any edits.

**Resetting deletes school data.** Use a fresh database for another demo. The seed refuses `--reset` unless `ALLOW_SEED_RESET=true` is also set. Keep that flag off for any database you want to preserve.

### 3. Start both servers

In one terminal, run the API.

```sh
npm run dev --prefix backend
```

In another terminal, run the frontend.

```sh
npm run dev --prefix frontend -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [FirstGear](http://127.0.0.1:5173/). The [health endpoint](http://127.0.0.1:4000/health) should return `{"status":"ok"}`. Sign in and open **Today** or **Dashboard** to verify the database connection too.

## Verification

```sh
npm run lint --prefix backend
npm test --prefix backend
npm run build --prefix backend
npm run build --prefix frontend
```

The backend uses Vitest and Supertest. The database reset helper accepts only a local `firstgear_test` database. The integrated run passed **106 tests across 23 files**, with no skips. Browser checks covered 32 signed-in page and role combinations at 360, 1024 and 1440 pixels. Touch signing was tested with browser emulation. Physical-phone testing and hosted cold starts remain unverified.

## Project structure

| Path | Purpose |
| --- | --- |
| [frontend/src/App.tsx](frontend/src/App.tsx) | React routes and role guards |
| [frontend/src/pages](frontend/src/pages) | Staff, instructor, learner, parent, owner and account screens |
| [frontend/src/api](frontend/src/api) | Typed API calls, authentication and optional sample sessions |
| [backend/src/app.ts](backend/src/app.ts) | Express application and router registration |
| [backend/src/modules](backend/src/modules) | Admissions, scheduling, licensing, training, fleet, billing, reports and notices |
| [backend/src/db](backend/src/db) | PostgreSQL pool, migration runner, records and seed scenarios |
| [backend/tests](backend/tests) | API integration tests and unit tests |

API routes use the `/api` prefix except for `/health`. Authenticated requests include `Authorization: Bearer <token>`. Amounts are integer paise. Calendar dates use Pune time, and timestamps include an offset. Validation errors carry `details[].path` so forms can identify the affected fields. The inbox polls every 15 seconds.

For implementation details, see the [team roadmap](docs/roadmap/00_START_HERE.md), [frontend](docs/roadmap/FRONTEND.md), [core API](docs/roadmap/BACKEND_1.md), [operations](docs/roadmap/BACKEND_2.md) and [database](docs/roadmap/DATABASE.md) notes.

## Deployment

[render.yaml](render.yaml) defines the API, static site and PostgreSQL database. Set the API’s `FRONTEND_URL` to the actual site origin and the frontend’s `VITE_API_URL` to the API URL ending in `/api`. Rebuild the site after a URL change. The blueprint enables demo seeding by default. Set `SEED_DEMO_DATA=false` for a non-demo deployment. For a demo, set `DEMO_PASSWORD` privately.

Keep the single-page application rewrite to `/index.html` so direct links such as `/office/enquiries` work after refresh. The [Vercel configuration](frontend/vercel.json) includes this rewrite for a standalone frontend.
