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
