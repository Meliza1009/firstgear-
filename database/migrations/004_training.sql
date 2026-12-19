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
