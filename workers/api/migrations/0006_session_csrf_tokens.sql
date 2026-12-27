-- Additional hashed CSRF tokens allow a session to recover a token in another
-- tab without invalidating a token already held by an active tab.
CREATE TABLE admin_session_csrf_tokens (
  session_id TEXT NOT NULL REFERENCES admin_sessions(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL CHECK (length(trim(token_hash)) = 64),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  expires_at TEXT NOT NULL CHECK (length(trim(expires_at)) > 0),
  PRIMARY KEY (session_id, token_hash)
);

CREATE INDEX idx_admin_session_csrf_tokens_session_id
  ON admin_session_csrf_tokens (session_id);
