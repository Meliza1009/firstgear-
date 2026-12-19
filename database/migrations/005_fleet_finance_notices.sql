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
