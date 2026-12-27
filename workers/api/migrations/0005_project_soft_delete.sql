-- 0005_project_soft_delete.sql
-- Recoverable project deletion.
-- Preserve project status, featured state, ordering and media references.

ALTER TABLE projects
ADD COLUMN deleted_at TEXT
CHECK (deleted_at IS NULL OR length(trim(deleted_at)) > 0);

ALTER TABLE projects
ADD COLUMN deleted_by TEXT
CHECK (deleted_by IS NULL OR length(trim(deleted_by)) > 0);

CREATE INDEX idx_projects_deleted_at
ON projects (deleted_at, updated_at DESC);
