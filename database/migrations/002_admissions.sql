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
