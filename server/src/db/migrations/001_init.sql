-- Initial schema. Lifted (with renaming) from the legacy app's data shape so
-- the import path was straightforward.

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         VARCHAR(255) NOT NULL UNIQUE,
  full_name     VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(32)  NOT NULL CHECK (role IN ('admin', 'manager', 'analyst', 'viewer')),
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS clients (
  id          SERIAL PRIMARY KEY,
  name        VARCHAR(255) NOT NULL,
  contact_name  VARCHAR(255),
  contact_email VARCHAR(255),
  notes       TEXT,
  is_archived BOOLEAN     NOT NULL DEFAULT FALSE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS clients_name_idx ON clients (LOWER(name));

CREATE TABLE IF NOT EXISTS engagements (
  id          SERIAL PRIMARY KEY,
  client_id   INTEGER     NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
  manager_id  INTEGER     NOT NULL REFERENCES users(id)   ON DELETE RESTRICT,
  title       VARCHAR(255) NOT NULL,
  status      VARCHAR(32)  NOT NULL DEFAULT 'active'
              CHECK (status IN ('active', 'on_hold', 'closed')),
  starts_on   DATE        NOT NULL,
  ends_on     DATE,
  budget_hours NUMERIC(10, 2),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS engagements_client_idx  ON engagements (client_id);
CREATE INDEX IF NOT EXISTS engagements_manager_idx ON engagements (manager_id);
CREATE INDEX IF NOT EXISTS engagements_status_idx  ON engagements (status);

CREATE TABLE IF NOT EXISTS time_entries (
  id            SERIAL PRIMARY KEY,
  engagement_id INTEGER     NOT NULL REFERENCES engagements(id) ON DELETE CASCADE,
  user_id       INTEGER     NOT NULL REFERENCES users(id)       ON DELETE RESTRICT,
  worked_on     DATE        NOT NULL,
  hours         NUMERIC(5, 2) NOT NULL CHECK (hours > 0 AND hours <= 24),
  description   TEXT        NOT NULL,
  billable      BOOLEAN     NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS time_entries_engagement_idx ON time_entries (engagement_id);
CREATE INDEX IF NOT EXISTS time_entries_user_idx       ON time_entries (user_id);
CREATE INDEX IF NOT EXISTS time_entries_worked_on_idx  ON time_entries (worked_on);

CREATE TABLE IF NOT EXISTS audit_log (
  id          BIGSERIAL PRIMARY KEY,
  actor_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  actor_role  VARCHAR(32),
  action      VARCHAR(255) NOT NULL,
  target_type VARCHAR(64),
  target_id   VARCHAR(64),
  payload     JSONB,
  ip          VARCHAR(64),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS audit_log_actor_idx      ON audit_log (actor_id);
CREATE INDEX IF NOT EXISTS audit_log_created_at_idx ON audit_log (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_log_target_idx     ON audit_log (target_type, target_id);
