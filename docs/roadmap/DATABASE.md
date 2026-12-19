# Roadmap — DB (database, seeds, reports)

Give this file and `AGENTS.md` to your AI agent. Work the steps in order. You are the only person who changes the schema, and only by adding a new numbered migration file.

> Section numbers such as 8.2 or 9.3 are the same in every roadmap file, so "see 9.3" always means the same text.
> `CSn` marks a common-sense rule; the list is in `00_START_HERE.md`. Roles: Ow owner, Of office, In instructor, Le learner, Pa parent.

## Steps

| Step | Hours | Build | Needs from others | Done when |
|---|---|---|---|---|
| DB-1 | 0–0.5 | PostgreSQL on your laptop, with the `firstgear` role and the `firstgear` and `firstgear_test` databases (5.5 below). Post the steps to the team and help anyone stuck. | — | Everyone who runs the API has both databases |
| DB-2 | 0.5–1.25 | `backend/src/db/pool.ts` and `db/migrate.ts`, exactly as named in "Pieces every lane relies on" (`00_START_HERE.md`). The migration runner takes an advisory lock, keeps a `schema_migrations` table, runs each file in its own transaction, and finds the folder three levels up from its own file so it works from `src/db` and from `dist/db`. | — | `npm run migrate` runs with no migration files and exits cleanly |
| DB-3 | 1.25–2 | The five migration files, with the SQL in 6.3 below, unchanged | — | `npm run migrate` gives the 30 tables in both databases (CP1) |
| DB-4 | 2–3 | `db/seed.ts` and `db/seeds/`: settings (6.6), the four courses, one login per role with the password from `DEMO_PASSWORD`; then 10 instructors, Car 1–12, Scooter 1–6, skills. Flags `--reset` (only when `ALLOW_SEED_RESET=true`) and `--demo-now=`. Running it twice changes nothing. | BE2-1 (`hashPassword`) | `npm run seed` twice leaves the same row counts |
| DB-5 | 3–4 | `lib/money.ts` and `modules/finance/invoice.ts`: the lines for an enrolment bill, an extra-lesson bill and a licence-service line (9.11) | — | Tier 1 tests U3 and U4: the five amounts in 9.11 come out exactly |
| DB-6 | 4–6 | Seed for scenes 1 and 2 (11.3 in `00_START_HERE.md`): learners, enquiries, enrolments with bills, lessons. Insert each lesson with its three reservations, the way the app does. | BE1-4 | The seed runs clean |
| DB-7 | 6–7 | The lesson-count query (6.5) and the learner-history query, handed to BE1 | — | Counts match the seed by hand (CP2) |
| DB-8 | 7–9.5 | Seed for scenes 3 and 5: the learner on lesson 12 with rating history, ten learners with a licence test next week and varied scores, fleet records, about 30 practice questions (written by you; say in the demo they are samples) | — | The seed runs clean |
| DB-9 | 9.5–12 | Report queries, part 1: cost per vehicle, breakdowns per vehicle, first-try pass rate, enquiry conversion (9.12) | — | Results match fixtures counted by hand (CP3) |
| DB-10 | 12–14.5 | Seed for scenes 4 and 6: licences at day 29, day 30 and near expiry; fail then pass; two tests wanting Car 4; a test last Friday with no result yet; payments by cash, card and UPI; expenses; fines; a late cancellation. `seeds/expected.ts` with the totals computed by hand. | — | The seed runs clean |
| DB-11 | 14.5–17 | The rest of the report queries, `GET /reports/owner`, `GET /reports/owner.csv` (totals only, no names) | BE2-10 | The report equals `expected.ts`; empty periods give `null` rates (CP4) |
| DB-12 | 17–19.5 | Frontend: W1 Owner dashboard under `frontend/src/pages/owner/`, with Recharts, the today / week / month switch, CSV download and print, using FE's UI kit | FE-2 | The numbers on screen equal the API |
| DB-13 | 19.5–21 | Frontend: W2 Settings, the instructor form on O5, S1 My account (change password). First to be cut if time is short. | BE1-15, BE2-11 | The owner changes a price from the screen (CP5) |
| DB-14 | 21–22 | Reseed Render from a laptop with the demo clock (11.6 below); check the data | BE1-17 | The deployed app shows the demo Monday |
| DB-15 | 22–24 | Tier 2 tests (A1 permissions, A23 and A24 reports), rehearsal | — | — |

### 5.5 Starting everything on localhost

Once per machine (Ubuntu 26.04; needs your password; expected to install PostgreSQL 18.7 and start it on port 5432):

```bash
sudo apt install -y postgresql
sudo -u postgres psql -c "CREATE ROLE firstgear LOGIN PASSWORD 'firstgear'"
sudo -u postgres createdb -O firstgear firstgear
sudo -u postgres createdb -O firstgear firstgear_test
```

The password `firstgear` is for local development only. Teammates on other systems install PostgreSQL their usual way and run the same three SQL steps. I ran the schema on 18.7 only.

Every time:

```bash
cp .env.example .env              # first time only; then set JWT_SECRET and DEMO_PASSWORD
npm ci --prefix backend
npm ci --prefix frontend
npm run migrate --prefix backend
npm run seed --prefix backend
npm run dev --prefix backend      # terminal 1: http://localhost:4000
npm run dev --prefix frontend     # terminal 2: http://localhost:5173
```

Checks before pushing: `npm run lint --prefix backend`, `npm test --prefix backend`, `npm run build --prefix backend`, `npm run build --prefix frontend`.

### 6.1 Tables and why each exists

| Table | Holds | PDF requirement |
|---|---|---|
| `settings` | Opening hours, prices, sample values | R2.1, R2.7, R2.8 |
| `users` | Logins for the five roles | [STACK] |
| `instructors` | Woman or not, shifts, hourly rate | R2.2, R2.3, R6.5 |
| `instructor_absences` | Sick days and leave | C2, scene 3 |
| `vehicles` | 12 cars, 6 scooters, next service date, insurance end date | F1, R5.2, CS3 |
| `vehicle_unavailability` | Breakdowns and garage visits | C2, R5.3, R5.6 |
| `vehicle_papers`, `vehicle_services`, `vehicle_fuel` | Papers, services, fuel costs | R5.1, R6.6 |
| `courses` | The four courses and what each includes | F2–F5 |
| `learners` | The person, created at the first enquiry | R1.1, R1.4 |
| `learner_parents` | Which parent login may see which learner | R1.3, R3.3 |
| `enquiries` | Each call, walk-in or WhatsApp enquiry, with its follow-up date | R1.1, R6.6, CS4 |
| `files` | ID proof, address proof, photos, signatures, vehicle papers | R1.5, R1.6, R5.1 |
| `enrolments` | A learner on a course, preferences, signed form | R1.4, R1.6, R2.6 |
| `learner_licences` | Issue date; earliest test date and expiry computed | R4.1, R4.3 |
| `driving_tests` | Each attempt and its outcome | R4.4–R4.6, R6.6 |
| `lessons` | Every lesson: course, extra or trial | R2.x, R3.1, R6.5 |
| `reservations` | Which instructor, vehicle and learner is busy when. Holds the no-clash rule. | R2.9, R4.4, CS1, CS2 |
| `skills`, `lesson_skill_ratings` | What was practised and how well | R3.1, R3.2 |
| `course_sessions` | Simulator, theory and road-signs attendance | F2, F3 |
| `quiz_questions`, `quiz_attempts` | Practice tests | R3.4, R3.5 |
| `reviews` | The review asked for after a pass | R4.6 |
| `fines` | Fine and who it was traced to | R5.5 |
| `invoices`, `invoice_lines`, `payments` | Bills, their lines, each payment | R6.1–R6.4 |
| `notifications` | Reminders and alerts | R2.5, R4.3, R5.2–R5.4 |

### 6.2 Rules the database itself enforces

| Rule | How |
|---|---|
| No instructor, vehicle or learner in two places (R2.9, CS1) | Three exclusion constraints on `reservations`. Lessons and driving tests share the table, so a test car cannot clash with a lesson, and a learner cannot have a lesson during their test. |
| Travel gap around a pick-up (CS2) | A pick-up lesson's instructor and vehicle rows are stored wider by the gap on each side, so the same constraints enforce it. The learner's row is the lesson itself. |
| Earliest test date and licence expiry (R4.1) | Generated columns: `issued_on + 30` and `issued_on + 6 months`. Nobody types them. |
| An enquiry becomes at most one enrolment (R1.4) | `enrolments.enquiry_id` is unique. |
| One open test per enrolment; attempt numbers do not repeat | Partial unique index and a unique pair. |
| A completed lesson always has minutes and a pay rate (R6.5) | Check constraint. |
| Only a learner's own cancellation can be "late" (R2.7) | Check constraint. |
| Payment method is cash, card or UPI (R6.2) | Check constraint. |
| One reminder per event (R2.5) | Unique index on `(user_id, dedupe_key)`. |
| A payment submission is recorded once (CS8) | `payments.client_ref` is unique. |
| Files are at most 2 MB and of an allowed type | Check constraints. |

Not enforced by the database, enforced in code inside a transaction: opening hours, shift fit, absence and breakdown windows, lesson countdown, the 3-hour rule, overpayment, the insurance end date.

### 6.3 Migrations

Five files in `database/migrations/`, applied in name order, each in its own transaction, recorded in `schema_migrations`. This is the exact SQL I ran on PostgreSQL 18.7.

**`001_core.sql`**

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE settings (
  key         TEXT PRIMARY KEY,
  value       JSONB NOT NULL,
  is_sample   BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL
);

CREATE TABLE users (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  email         TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL DEFAULT '',
  role          TEXT NOT NULL CHECK (role IN ('owner','office','instructor','learner','parent')),
  is_active     BOOLEAN NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_email_key ON users (lower(email));

CREATE TABLE instructors (
  id                INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id           INTEGER NOT NULL UNIQUE REFERENCES users(id),
  is_woman          BOOLEAN NOT NULL DEFAULT FALSE,
  works_morning     BOOLEAN NOT NULL DEFAULT TRUE,
  works_evening     BOOLEAN NOT NULL DEFAULT FALSE,
  hourly_rate_paise INTEGER NOT NULL CHECK (hourly_rate_paise >= 0),
  is_active         BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (works_morning OR works_evening)
);

CREATE TABLE instructor_absences (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  instructor_id INTEGER NOT NULL REFERENCES instructors(id),
  starts_at     TIMESTAMPTZ NOT NULL,
  ends_at       TIMESTAMPTZ NOT NULL,
  reason        TEXT NOT NULL DEFAULT '',
  created_by    INTEGER REFERENCES users(id),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX instructor_absences_lookup ON instructor_absences (instructor_id, starts_at, ends_at);

CREATE TABLE vehicles (
  id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  label               TEXT NOT NULL UNIQUE,
  plate               TEXT NOT NULL UNIQUE,
  vehicle_type        TEXT NOT NULL CHECK (vehicle_type IN ('car','scooter')),
  next_service_due_on DATE,
  insurance_expires_on DATE,
  is_active           BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE vehicle_unavailability (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id  INTEGER NOT NULL REFERENCES vehicles(id),
  kind        TEXT NOT NULL CHECK (kind IN ('breakdown','garage')),
  starts_at   TIMESTAMPTZ NOT NULL,
  ends_at     TIMESTAMPTZ,
  note        TEXT NOT NULL DEFAULT '',
  reported_by INTEGER REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX vehicle_unavailability_lookup ON vehicle_unavailability (vehicle_id, starts_at);

CREATE TABLE vehicle_services (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id   INTEGER NOT NULL REFERENCES vehicles(id),
  service_date DATE NOT NULL,
  description  TEXT NOT NULL,
  cost_paise   INTEGER NOT NULL CHECK (cost_paise >= 0),
  created_by   INTEGER REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_services_lookup ON vehicle_services (vehicle_id, service_date);

CREATE TABLE vehicle_fuel (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
  fuel_date  DATE NOT NULL,
  cost_paise INTEGER NOT NULL CHECK (cost_paise > 0),
  note       TEXT NOT NULL DEFAULT '',
  created_by INTEGER REFERENCES users(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_fuel_lookup ON vehicle_fuel (vehicle_id, fuel_date);

CREATE TABLE courses (
  id                        INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  code                      TEXT NOT NULL UNIQUE,
  name                      TEXT NOT NULL,
  vehicle_type              TEXT CHECK (vehicle_type IN ('car','scooter')),
  price_paise               INTEGER NOT NULL CHECK (price_paise > 0),
  priced_per_lesson         BOOLEAN NOT NULL DEFAULT FALSE,
  lessons_included          INTEGER CHECK (lessons_included > 0),
  lesson_minutes            INTEGER NOT NULL CHECK (lesson_minutes > 0),
  simulator_sessions        INTEGER NOT NULL DEFAULT 0 CHECK (simulator_sessions >= 0),
  includes_pickup           BOOLEAN NOT NULL DEFAULT FALSE,
  includes_theory_classes   BOOLEAN NOT NULL DEFAULT FALSE,
  includes_road_signs_class BOOLEAN NOT NULL DEFAULT FALSE,
  includes_licence_help     BOOLEAN NOT NULL DEFAULT FALSE,
  for_licence_holders       BOOLEAN NOT NULL DEFAULT FALSE,
  CHECK (priced_per_lesson = (lessons_included IS NULL))
);
```

**`002_admissions.sql`**

```sql
CREATE SEQUENCE learner_code_seq;

CREATE TABLE learners (
  id            INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_code  TEXT NOT NULL UNIQUE DEFAULT ('FG-' || lpad(nextval('learner_code_seq')::text, 5, '0')),
  user_id       INTEGER UNIQUE REFERENCES users(id),
  full_name     TEXT NOT NULL,
  phone         TEXT NOT NULL,
  email         TEXT NOT NULL DEFAULT '',
  date_of_birth DATE,
  address       TEXT NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX learners_phone ON learners (phone);
CREATE INDEX learners_name ON learners (lower(full_name));

CREATE TABLE learner_parents (
  learner_id      INTEGER NOT NULL REFERENCES learners(id),
  parent_user_id  INTEGER NOT NULL REFERENCES users(id),
  pays_for_course BOOLEAN NOT NULL DEFAULT TRUE,
  PRIMARY KEY (learner_id, parent_user_id)
);
CREATE INDEX learner_parents_parent ON learner_parents (parent_user_id);

CREATE TABLE enquiries (
  id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id          INTEGER NOT NULL REFERENCES learners(id),
  source              TEXT NOT NULL CHECK (source IN ('call','walk_in','whatsapp')),
  vehicle_type        TEXT NOT NULL CHECK (vehicle_type IN ('car','scooter')),
  course_id           INTEGER REFERENCES courses(id),
  has_learner_licence BOOLEAN NOT NULL DEFAULT FALSE,
  wants_trial         BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_address      TEXT NOT NULL DEFAULT '',
  pickup_time_note    TEXT NOT NULL DEFAULT '',
  enquirer_name       TEXT NOT NULL DEFAULT '',
  enquirer_phone      TEXT NOT NULL DEFAULT '',
  notes               TEXT NOT NULL DEFAULT '',
  follow_up_on        DATE,
  status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open','trial_booked','enrolled','closed')),
  created_by          INTEGER REFERENCES users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX enquiries_status ON enquiries (status, created_at);
CREATE INDEX enquiries_learner ON enquiries (learner_id);

CREATE TABLE files (
  id          INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id  INTEGER REFERENCES learners(id),
  vehicle_id  INTEGER REFERENCES vehicles(id),
  kind        TEXT NOT NULL CHECK (kind IN ('id_proof','address_proof','photo','signature','vehicle_paper')),
  filename    TEXT NOT NULL,
  mime_type   TEXT NOT NULL CHECK (mime_type IN ('image/jpeg','image/png','application/pdf')),
  size_bytes  INTEGER NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 2097152),
  content     BYTEA NOT NULL,
  uploaded_by INTEGER REFERENCES users(id),
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((learner_id IS NOT NULL) <> (vehicle_id IS NOT NULL)),
  CHECK ((kind = 'vehicle_paper') = (vehicle_id IS NOT NULL)),
  CHECK (octet_length(content) = size_bytes)
);
CREATE INDEX files_learner ON files (learner_id, kind);
-- "collected once": one current ID proof and one current address proof per learner (photos may be several)
CREATE UNIQUE INDEX files_one_per_learner_doc ON files (learner_id, kind) WHERE kind IN ('id_proof','address_proof');

CREATE TABLE vehicle_papers (
  id         INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id INTEGER NOT NULL REFERENCES vehicles(id),
  title      TEXT NOT NULL,
  expires_on DATE,
  file_id    INTEGER REFERENCES files(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX vehicle_papers_expiry ON vehicle_papers (expires_on) WHERE expires_on IS NOT NULL;

CREATE TABLE enrolments (
  id                     INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id             INTEGER NOT NULL REFERENCES learners(id),
  course_id              INTEGER NOT NULL REFERENCES courses(id),
  enquiry_id             INTEGER UNIQUE REFERENCES enquiries(id),
  vehicle_type           TEXT NOT NULL CHECK (vehicle_type IN ('car','scooter')),
  lessons_purchased      INTEGER NOT NULL CHECK (lessons_purchased > 0),
  extra_lessons          INTEGER NOT NULL DEFAULT 0 CHECK (extra_lessons >= 0),
  wants_pickup           BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_address         TEXT NOT NULL DEFAULT '',
  wants_woman_instructor BOOLEAN NOT NULL DEFAULT FALSE,
  ll_test_on             DATE,
  form_text              TEXT NOT NULL,
  signature_file_id      INTEGER REFERENCES files(id),
  signed_at              TIMESTAMPTZ,
  status                 TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')),
  enrolled_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by             INTEGER REFERENCES users(id),
  CHECK ((signature_file_id IS NULL) = (signed_at IS NULL))
);
CREATE INDEX enrolments_learner ON enrolments (learner_id);
CREATE INDEX enrolments_enrolled_at ON enrolments (enrolled_at);
```

**`003_scheduling.sql`**

```sql
CREATE TABLE learner_licences (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id     INTEGER NOT NULL REFERENCES learners(id),
  vehicle_type   TEXT NOT NULL CHECK (vehicle_type IN ('car','scooter')),
  licence_number TEXT NOT NULL DEFAULT '',
  issued_on      DATE NOT NULL,
  -- PDF p.4: driving test at least 30 days after issue; licence runs out after six months
  earliest_test_on DATE GENERATED ALWAYS AS (issued_on + 30) STORED,
  expires_on       DATE GENERATED ALWAYS AS ((issued_on + INTERVAL '6 months')::date) STORED,
  created_by     INTEGER REFERENCES users(id),
  created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (learner_id, vehicle_type, issued_on)
);
CREATE INDEX learner_licences_expiry ON learner_licences (expires_on);

CREATE TABLE driving_tests (
  id                  INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id          INTEGER NOT NULL REFERENCES learners(id),
  enrolment_id        INTEGER NOT NULL REFERENCES enrolments(id),
  licence_id          INTEGER NOT NULL REFERENCES learner_licences(id),
  starts_at           TIMESTAMPTZ NOT NULL,
  ends_at             TIMESTAMPTZ NOT NULL,
  vehicle_id          INTEGER REFERENCES vehicles(id),
  attempt_no          INTEGER NOT NULL CHECK (attempt_no >= 1),
  outcome             TEXT NOT NULL DEFAULT 'scheduled' CHECK (outcome IN ('scheduled','passed','failed')),
  outcome_recorded_at TIMESTAMPTZ,
  needs_reschedule    BOOLEAN NOT NULL DEFAULT FALSE,
  created_by          INTEGER REFERENCES users(id),
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK ((outcome = 'scheduled') = (outcome_recorded_at IS NULL)),
  UNIQUE (enrolment_id, attempt_no)
);
CREATE UNIQUE INDEX driving_tests_one_open ON driving_tests (enrolment_id) WHERE outcome = 'scheduled';
CREATE INDEX driving_tests_recorded ON driving_tests (outcome_recorded_at) WHERE outcome <> 'scheduled';

CREATE TABLE lessons (
  id               INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id       INTEGER NOT NULL REFERENCES learners(id),
  enrolment_id     INTEGER REFERENCES enrolments(id),
  kind             TEXT NOT NULL CHECK (kind IN ('course','extra','trial')),
  instructor_id    INTEGER NOT NULL REFERENCES instructors(id),
  vehicle_id       INTEGER NOT NULL REFERENCES vehicles(id),
  starts_at        TIMESTAMPTZ NOT NULL,
  ends_at          TIMESTAMPTZ NOT NULL,
  pickup           BOOLEAN NOT NULL DEFAULT FALSE,
  pickup_address   TEXT NOT NULL DEFAULT '',
  status           TEXT NOT NULL DEFAULT 'booked' CHECK (status IN ('booked','completed','no_show','cancelled','cancelled_late')),
  needs_reschedule BOOLEAN NOT NULL DEFAULT FALSE,
  cancelled_at     TIMESTAMPTZ,
  cancelled_by     TEXT CHECK (cancelled_by IN ('learner','school')),
  actual_minutes   INTEGER CHECK (actual_minutes >= 0),
  pay_rate_paise   INTEGER CHECK (pay_rate_paise >= 0),
  instructor_note  TEXT NOT NULL DEFAULT '',
  completed_at     TIMESTAMPTZ,
  created_by       INTEGER REFERENCES users(id),
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at),
  CHECK ((kind = 'trial') = (enrolment_id IS NULL)),
  CHECK (status <> 'completed' OR (actual_minutes IS NOT NULL AND pay_rate_paise IS NOT NULL AND completed_at IS NOT NULL)),
  CHECK (status NOT IN ('cancelled','cancelled_late') OR (cancelled_at IS NOT NULL AND cancelled_by IS NOT NULL)),
  CHECK (status <> 'cancelled_late' OR cancelled_by = 'learner')
);
CREATE INDEX lessons_enrolment ON lessons (enrolment_id, status);
CREATE INDEX lessons_instructor_time ON lessons (instructor_id, starts_at);
CREATE INDEX lessons_vehicle_time ON lessons (vehicle_id, starts_at);
CREATE INDEX lessons_learner_time ON lessons (learner_id, starts_at);
CREATE INDEX lessons_starts ON lessons (starts_at);

-- One calendar for lessons and test-day cars. The exclusion constraints are the final guard for PDF p.3:
-- "Two lessons must never end up with the same instructor or the same car at the same time."
-- The learner constraint is a common-sense addition (CS1). A pick-up lesson stores its instructor and vehicle
-- ranges wider by the travel gap on each side (CS2); the learner range is the lesson itself.
CREATE TABLE reservations (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  instructor_id   INTEGER REFERENCES instructors(id),
  vehicle_id      INTEGER REFERENCES vehicles(id),
  learner_id      INTEGER REFERENCES learners(id),
  during          TSTZRANGE NOT NULL,
  lesson_id       INTEGER REFERENCES lessons(id) ON DELETE CASCADE,
  driving_test_id INTEGER REFERENCES driving_tests(id) ON DELETE CASCADE,
  CHECK (num_nonnulls(instructor_id, vehicle_id, learner_id) = 1),
  CHECK ((lesson_id IS NOT NULL) <> (driving_test_id IS NOT NULL)),
  CHECK (NOT isempty(during) AND NOT lower_inf(during) AND NOT upper_inf(during)),
  CONSTRAINT reservations_instructor_no_overlap EXCLUDE USING gist (instructor_id WITH =, during WITH &&) WHERE (instructor_id IS NOT NULL),
  CONSTRAINT reservations_vehicle_no_overlap    EXCLUDE USING gist (vehicle_id WITH =, during WITH &&) WHERE (vehicle_id IS NOT NULL),
  CONSTRAINT reservations_learner_no_overlap    EXCLUDE USING gist (learner_id WITH =, during WITH &&) WHERE (learner_id IS NOT NULL)
);
CREATE INDEX reservations_lesson ON reservations (lesson_id);
CREATE INDEX reservations_test ON reservations (driving_test_id);
```

**`004_training.sql`**

```sql
CREATE TABLE skills (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('car','scooter')),
  name         TEXT NOT NULL,
  sort_order   INTEGER NOT NULL DEFAULT 0,
  UNIQUE (vehicle_type, name)
);

CREATE TABLE lesson_skill_ratings (
  lesson_id INTEGER NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  skill_id  INTEGER NOT NULL REFERENCES skills(id),
  rating    SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 3),
  PRIMARY KEY (lesson_id, skill_id)
);
CREATE INDEX lesson_skill_ratings_skill ON lesson_skill_ratings (skill_id);

CREATE TABLE course_sessions (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  enrolment_id INTEGER NOT NULL REFERENCES enrolments(id),
  kind         TEXT NOT NULL CHECK (kind IN ('simulator','theory','road_signs')),
  attended_on  DATE NOT NULL,
  recorded_by  INTEGER REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX course_sessions_enrolment ON course_sessions (enrolment_id, kind);

CREATE TABLE quiz_questions (
  id             INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  topic          TEXT NOT NULL CHECK (topic IN ('road_signs','traffic_rules')),
  question       TEXT NOT NULL,
  options        JSONB NOT NULL,
  correct_option SMALLINT NOT NULL,
  is_active      BOOLEAN NOT NULL DEFAULT TRUE,
  CHECK (jsonb_typeof(options) = 'array'),
  CHECK (correct_option >= 0 AND correct_option < jsonb_array_length(options))
);

CREATE TABLE quiz_attempts (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id   INTEGER NOT NULL REFERENCES learners(id),
  total        SMALLINT NOT NULL CHECK (total > 0),
  score        SMALLINT NOT NULL,
  answers      JSONB NOT NULL,
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (score BETWEEN 0 AND total)
);
CREATE INDEX quiz_attempts_learner ON quiz_attempts (learner_id, submitted_at DESC);

CREATE TABLE reviews (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  learner_id   INTEGER NOT NULL REFERENCES learners(id),
  enrolment_id INTEGER NOT NULL UNIQUE REFERENCES enrolments(id),
  rating       SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
```

**`005_fleet_finance_notices.sql`**

```sql
CREATE TABLE fines (
  id              INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  vehicle_id      INTEGER NOT NULL REFERENCES vehicles(id),
  offence_at      TIMESTAMPTZ NOT NULL,
  description     TEXT NOT NULL,
  amount_paise    INTEGER NOT NULL CHECK (amount_paise > 0),
  lesson_id       INTEGER REFERENCES lessons(id),
  driving_test_id INTEGER REFERENCES driving_tests(id),
  instructor_id   INTEGER REFERENCES instructors(id),
  learner_id      INTEGER REFERENCES learners(id),
  traced_by       TEXT NOT NULL DEFAULT 'none' CHECK (traced_by IN ('system','staff','none')),
  trace_basis     TEXT CHECK (trace_basis IN ('lesson','test','between_lessons','manual')),
  created_by      INTEGER REFERENCES users(id),
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (traced_by = 'none' OR instructor_id IS NOT NULL OR learner_id IS NOT NULL),
  CHECK ((traced_by = 'none') = (trace_basis IS NULL))
);
CREATE INDEX fines_vehicle ON fines (vehicle_id, offence_at);

CREATE SEQUENCE invoice_no_seq;
CREATE SEQUENCE receipt_no_seq;

CREATE TABLE invoices (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_no   TEXT NOT NULL UNIQUE DEFAULT ('INV-' || lpad(nextval('invoice_no_seq')::text, 6, '0')),
  learner_id   INTEGER NOT NULL REFERENCES learners(id),
  enrolment_id INTEGER REFERENCES enrolments(id),
  issued_on    DATE NOT NULL,
  created_by   INTEGER REFERENCES users(id),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX invoices_learner ON invoices (learner_id);
CREATE INDEX invoices_issued ON invoices (issued_on);

CREATE TABLE invoice_lines (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  invoice_id   INTEGER NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  category     TEXT NOT NULL CHECK (category IN ('course_fee','extra_lesson','licence_service','refresher','gst','government_fee')),
  description  TEXT NOT NULL,
  amount_paise INTEGER NOT NULL CHECK (amount_paise >= 0),
  course_id    INTEGER REFERENCES courses(id)
);
CREATE INDEX invoice_lines_invoice ON invoice_lines (invoice_id);

CREATE TABLE payments (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  receipt_no   TEXT NOT NULL UNIQUE DEFAULT ('RCP-' || lpad(nextval('receipt_no_seq')::text, 6, '0')),
  invoice_id   INTEGER NOT NULL REFERENCES invoices(id),
  amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
  method       TEXT NOT NULL CHECK (method IN ('cash','card','upi')),
  reference    TEXT NOT NULL DEFAULT '',
  client_ref   TEXT NOT NULL UNIQUE,
  received_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  recorded_by  INTEGER REFERENCES users(id)
);
CREATE INDEX payments_invoice ON payments (invoice_id);
CREATE INDEX payments_received ON payments (received_at);

CREATE TABLE notifications (
  id           INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id      INTEGER NOT NULL REFERENCES users(id),
  kind         TEXT NOT NULL,
  title        TEXT NOT NULL,
  body         TEXT NOT NULL,
  link         TEXT NOT NULL DEFAULT '',
  dedupe_key   TEXT,
  email_status TEXT NOT NULL DEFAULT 'not_sent' CHECK (email_status IN ('not_sent','sent','failed')),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at      TIMESTAMPTZ
);
CREATE UNIQUE INDEX notifications_dedupe ON notifications (user_id, dedupe_key) WHERE dedupe_key IS NOT NULL;
CREATE INDEX notifications_user ON notifications (user_id, created_at DESC);
```

Migrations only go forward. To undo a change during the event, write the next numbered file. Never edit a file that has been applied on Render.

### 6.4 Seed order

Each step needs the ones before it.

1. `settings` (section 6.6)
2. `courses` (4 rows from PDF p.1)
3. `users` for owner and office
4. `users` + `instructors` (10)
5. `vehicles` (Car 1–12, Scooter 1–6)
6. `skills`, `quiz_questions`
7. `users` + `learners`, then `learner_parents`
8. `enquiries`
9. `files` (tiny generated placeholder images)
10. `enrolments`
11. `invoices`, `invoice_lines`, then `payments`
12. `learner_licences`
13. `lessons` with their three `reservations` each, then `lesson_skill_ratings`
14. `course_sessions`
15. `driving_tests` with their `reservations`
16. `instructor_absences`, `vehicle_unavailability`, `vehicle_papers`, `vehicle_services`, `vehicle_fuel`
17. `fines`, `quiz_attempts`

The seed inserts lessons the same way the app does (lesson plus its three reservations), so a bad fixture fails loudly instead of creating a clash.

`npm run seed` does nothing if the database already has users. `npm run seed -- --reset` empties every table first and refuses to run unless `ALLOW_SEED_RESET=true`. It is never part of server start.

### 6.5 Values that are computed, never stored

| Value | Definition |
|---|---|
| Lessons counted | Lessons on the enrolment with status `completed`, `no_show` or `cancelled_late` |
| Lessons entitled | `lessons_purchased + extra_lessons` |
| Lessons left (the countdown) | entitled − counted |
| Lessons still bookable | entitled − counted − lessons with status `booked` |
| Bill total | Sum of its lines |
| Bill balance | Total − sum of its payments |
| Vehicle available now | No `vehicle_unavailability` row covers now |
| Licence stage | Section 9.6 |
| Attempt is "first try" | `attempt_no = 1` |

### 6.6 Settings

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

## Money and reports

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

### 9.12 Owner report

All periods use Pune dates and end now. Today: from 00:00. Week: from Monday 00:00. Month: from the 1st.

| Number | Definition |
|---|---|
| Income by source | Sum of bill lines in categories `course_fee`, `extra_lesson`, `licence_service`, `refresher`, for bills issued in the period. GST and government fees are not income and are shown on their own. |
| Income per course | The same lines grouped by course |
| Collected by method | Sum of payments received in the period, by cash, card, UPI |
| Still owed | Sum over all bills of total minus payments, as of now. Not limited to the period. |
| Cost per vehicle | Services plus fuel dated in the period |
| Breakdowns per vehicle | Breakdown records that started in the period |
| First-try pass rate | Tests with `attempt_no = 1` and an outcome recorded in the period: passed ÷ (passed + failed) |
| Enquiry conversion | Enquiries created in the period that have an enrolment ÷ enquiries created in the period |
| Instructor pay | Per instructor: minutes of lessons completed in the period, and the sum of per-lesson pay |

Nothing to divide by: the rate is `null` and the screen shows "not available". Income here means billed, not cash received; the screen labels both.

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

## Screens you build

| Code | Route | Screen | Main actions |
|---|---|---|---|
| W1 | `/owner` | Owner dashboard | Today / week / month. Income by source and by course. Collected by method. Owed. Cost and breakdowns per vehicle. First-try pass rate. Enquiry conversion. Instructor hours and pay. Download CSV. Print. |
| W2 | `/owner/settings` | Settings | Edit prices, GST rate, shift hours, gaps, pass mark, lead times |
| S1 | `/account` | My account | Change password. Every role. |
| O5 | `/office/instructors` | Instructors | Shifts. Mark sick or on leave. Result list: moved, needs a new time. Owner: add or edit an instructor. |

On O5 you add only the owner's "add or edit an instructor" form; FE builds the rest of that screen.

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
