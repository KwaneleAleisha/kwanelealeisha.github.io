-- 0003_authentication.sql
-- Authentication support tables prepared for the future GitHub OAuth and session phase.
-- Store ONLY cryptographic hashes of session identifiers, CSRF tokens, OAuth states,
-- and login tickets. Never store raw bearer tokens, authorization codes, or secrets.

CREATE TABLE admin_sessions (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  github_user_id TEXT NOT NULL CHECK (length(trim(github_user_id)) > 0),
  github_login TEXT NOT NULL CHECK (length(trim(github_login)) > 0),
  csrf_token_hash TEXT NOT NULL CHECK (length(trim(csrf_token_hash)) > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL CHECK (length(trim(expires_at)) > 0),
  revoked_at TEXT CHECK (revoked_at IS NULL OR length(trim(revoked_at)) > 0)
);

CREATE INDEX idx_admin_sessions_expires_at
  ON admin_sessions (expires_at);

CREATE INDEX idx_admin_sessions_github_user_id
  ON admin_sessions (github_user_id);

CREATE TABLE oauth_states (
  state_hash TEXT PRIMARY KEY NOT NULL CHECK (length(trim(state_hash)) > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL CHECK (length(trim(expires_at)) > 0),
  used_at TEXT CHECK (used_at IS NULL OR length(trim(used_at)) > 0)
);

CREATE INDEX idx_oauth_states_expires_at
  ON oauth_states (expires_at);

CREATE TABLE login_tickets (
  ticket_hash TEXT PRIMARY KEY NOT NULL CHECK (length(trim(ticket_hash)) > 0),
  github_user_id TEXT NOT NULL CHECK (length(trim(github_user_id)) > 0),
  github_login TEXT NOT NULL CHECK (length(trim(github_login)) > 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL CHECK (length(trim(expires_at)) > 0),
  used_at TEXT CHECK (used_at IS NULL OR length(trim(used_at)) > 0)
);

CREATE INDEX idx_login_tickets_expires_at
  ON login_tickets (expires_at);
