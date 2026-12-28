-- Unified project editor video links. Existing project_videos rows remain compatible.
CREATE TABLE project_video_links (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  project_id TEXT NOT NULL,
  provider TEXT NOT NULL CHECK (provider IN ('youtube', 'vimeo')),
  video_url TEXT NOT NULL CHECK (length(trim(video_url)) > 0),
  video_id TEXT NOT NULL CHECK (length(trim(video_id)) > 0),
  embed_url TEXT NOT NULL CHECK (length(trim(embed_url)) > 0),
  title TEXT,
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
);

CREATE INDEX idx_project_video_links_project_display_order
  ON project_video_links (project_id, display_order);
