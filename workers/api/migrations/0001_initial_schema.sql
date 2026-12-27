-- 0001_initial_schema.sql
-- Initial schema for portfolio projects.
-- Foreign keys are enforced per-connection by Cloudflare D1.
-- All timestamps are stored as ISO-8601 UTC strings.

CREATE TABLE projects (
  id TEXT PRIMARY KEY NOT NULL CHECK (length(trim(id)) > 0),
  title TEXT NOT NULL CHECK (length(trim(title)) > 0),
  slug TEXT NOT NULL CHECK (
    length(trim(slug)) > 0
    AND slug = lower(slug)
    AND slug GLOB '[a-z0-9]*'
    AND slug NOT GLOB '*[^a-z0-9-]*'
    AND slug NOT GLOB '*-'
    AND slug NOT GLOB '*--*'
  ),
  summary TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  purpose TEXT NOT NULL DEFAULT '',
  significance TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  technologies_json TEXT NOT NULL DEFAULT '[]' CHECK (
    json_valid(technologies_json) = 1
    AND json_type(technologies_json) = 'array'
  ),
  github_url TEXT CHECK (github_url IS NULL OR length(trim(github_url)) > 0),
  live_demo_url TEXT CHECK (live_demo_url IS NULL OR length(trim(live_demo_url)) > 0),
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published')),
  featured INTEGER NOT NULL DEFAULT 0 CHECK (featured IN (0, 1)),
  display_order INTEGER NOT NULL DEFAULT 0 CHECK (display_order >= 0),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  published_at TEXT CHECK (published_at IS NULL OR length(trim(published_at)) > 0)
);

CREATE UNIQUE INDEX idx_projects_slug
  ON projects (slug);

CREATE INDEX idx_projects_status_featured_display_order
  ON projects (status, featured, display_order);

CREATE INDEX idx_projects_category_status_display_order
  ON projects (category, status, display_order);
