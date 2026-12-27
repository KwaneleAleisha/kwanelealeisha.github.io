-- Milestone 2 lifecycle and R2 media metadata. Existing rows remain valid.
ALTER TABLE projects ADD COLUMN archived_at TEXT;
ALTER TABLE projects ADD COLUMN archived_by TEXT;
CREATE INDEX idx_projects_archived_at ON projects (archived_at);

CREATE TABLE media_assets (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  object_key TEXT NOT NULL UNIQUE CHECK (length(trim(object_key)) > 0),
  original_filename TEXT NOT NULL CHECK (length(trim(original_filename)) > 0),
  mime_type TEXT NOT NULL CHECK (length(trim(mime_type)) > 0),
  media_type TEXT NOT NULL CHECK (media_type IN ('image', 'video')),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
  alt_text TEXT NOT NULL DEFAULT '',
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  is_thumbnail INTEGER NOT NULL DEFAULT 0 CHECK (is_thumbnail IN (0, 1)),
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);
CREATE INDEX idx_media_assets_project_id ON media_assets(project_id);
CREATE INDEX idx_media_assets_media_type ON media_assets(media_type);
