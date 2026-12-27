-- 0002_project_media.sql
-- Metadata tables for project gallery images (R2 object keys) and external video embeds.
--
-- Media count limits (maximum 7 images and maximum 2 videos per project)
-- MUST be enforced in application logic rather than database constraints alone.
--
-- Safe deletion procedure (D1 and R2 do not share a transaction):
-- 1. Load the project's object_key values from project_images.
-- 2. Delete the project row in D1 (cascades to project_images and project_videos).
-- 3. Delete the corresponding R2 objects (with retry/cleanup tracking on partial failure).
-- 4. Record an admin_audit_events entry.

CREATE TABLE project_images (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  project_id TEXT NOT NULL,
  object_key TEXT NOT NULL UNIQUE CHECK (length(trim(object_key)) > 0),
  alt_text TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL CHECK (length(trim(mime_type)) > 0),
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  is_thumbnail INTEGER NOT NULL DEFAULT 0 CHECK (is_thumbnail IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

CREATE INDEX idx_project_images_project_display_order
  ON project_images (project_id, display_order);

-- Guarantee at most one thumbnail image per project.
CREATE UNIQUE INDEX idx_project_images_single_thumbnail
  ON project_images (project_id)
  WHERE is_thumbnail = 1;

CREATE TABLE project_videos (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  project_id TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'google_drive' CHECK (provider IN ('google_drive')),
  embed_url TEXT NOT NULL CHECK (length(trim(embed_url)) > 0),
  title TEXT,
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  FOREIGN KEY (project_id) REFERENCES projects (id) ON DELETE CASCADE
);

CREATE INDEX idx_project_videos_project_display_order
  ON project_videos (project_id, display_order);
