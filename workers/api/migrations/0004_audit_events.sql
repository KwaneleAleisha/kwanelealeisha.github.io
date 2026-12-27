-- 0004_audit_events.sql
-- Append-oriented administrative audit trail.
-- Intentionally has no cascading foreign keys so audit records survive resource deletions.
-- metadata_json must contain minimal non-sensitive context only (never tokens or secrets).

CREATE TABLE admin_audit_events (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  github_user_id TEXT NOT NULL CHECK (length(trim(github_user_id)) > 0),
  action TEXT NOT NULL CHECK (length(trim(action)) > 0),
  resource_type TEXT NOT NULL CHECK (length(trim(resource_type)) > 0),
  resource_id TEXT,
  outcome TEXT NOT NULL DEFAULT 'success' CHECK (outcome IN ('success', 'failure', 'denied')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (
    json_valid(metadata_json) = 1
    AND json_type(metadata_json) = 'object'
  )
);

CREATE INDEX idx_admin_audit_events_created_at
  ON admin_audit_events (created_at DESC);

CREATE INDEX idx_admin_audit_events_resource
  ON admin_audit_events (resource_type, resource_id);

CREATE INDEX idx_admin_audit_events_github_user_id
  ON admin_audit_events (github_user_id);
