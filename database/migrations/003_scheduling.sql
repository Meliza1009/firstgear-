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
