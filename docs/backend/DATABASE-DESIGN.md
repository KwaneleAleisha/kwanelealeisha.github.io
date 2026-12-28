# Database Design

## Design principles

- D1 stores structured records and metadata.
- R2 stores image bytes.
- Store R2 object keys in D1, not binary file contents.
- Use migrations for every schema change.
- Use foreign keys where supported and enable/check their enforcement.
- Use parameterized SQL statements.
- Use UTC timestamps in a consistent ISO-8601 or integer representation.

## Proposed tables

### `projects`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | Primary key; generated server-side |
| `title` | TEXT | Required |
| `slug` | TEXT | Required, unique |
| `summary` | TEXT | Short public summary |
| `description` | TEXT | Main description |
| `purpose` | TEXT | Project purpose |
| `significance` | TEXT | Why the project matters |
| `category` | TEXT | Category |
| `technologies_json` | TEXT | JSON array of technology/tool names |
| `github_url` | TEXT | Nullable |
| `live_demo_url` | TEXT | Nullable |
| `status` | TEXT | `draft` or `published` |
| `featured` | INTEGER | Boolean 0/1 |
| `display_order` | INTEGER | Ordering value |
| `created_at` | TEXT | UTC |
| `updated_at` | TEXT | UTC |
| `published_at` | TEXT | Nullable UTC |

### `project_images`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | Primary key |
| `project_id` | TEXT | Foreign key to projects |
| `object_key` | TEXT | R2 key |
| `alt_text` | TEXT | Accessible description |
| `mime_type` | TEXT | Validated image MIME |
| `size_bytes` | INTEGER | Validated file size |
| `display_order` | INTEGER | Gallery order |
| `is_thumbnail` | INTEGER | Boolean 0/1 |
| `created_at` | TEXT | UTC |

There is no application-level maximum number of images. The thumbnail should preferably reference one of the project's image records rather than duplicate the file.

### `project_videos`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | Primary key |
| `project_id` | TEXT | Foreign key |
| `provider` | TEXT | Initially `google_drive` |
| `embed_url` | TEXT | Validated provider URL |
| `title` | TEXT | Optional display title |
| `display_order` | INTEGER | Order |
| `created_at` | TEXT | UTC |

There is no application-level maximum number of videos per project.

### `project_video_links`

The unified project editor stores validated external YouTube and Vimeo links in this additive table. Existing `project_videos` records remain compatible.

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | Primary key |
| `project_id` | TEXT | Foreign key to projects |
| `provider` | TEXT | `youtube` or `vimeo` |
| `video_url` | TEXT | Original validated HTTPS link |
| `video_id` | TEXT | Extracted provider identifier |
| `embed_url` | TEXT | Provider-safe embed URL |
| `title` | TEXT | Optional display title |
| `display_order` | INTEGER | Project-local order |
| `created_at` | TEXT | UTC |

### `admin_sessions` (if database-backed sessions are selected)

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | Session identifier or hash |
| `github_user_id` | TEXT | Stable GitHub numeric ID |
| `github_login` | TEXT | Login at authentication time |
| `csrf_token_hash` | TEXT | Store a hash if persisted |
| `created_at` | TEXT | UTC |
| `expires_at` | TEXT | UTC |
| `revoked_at` | TEXT | Nullable UTC |

Store only the minimum session information required. Consider storing a hash of the session token rather than the raw bearer value.

### `oauth_states` (if persisted)

| Column | Type | Notes |
|---|---|---|
| `state_hash` | TEXT | Primary key / hashed state |
| `created_at` | TEXT | UTC |
| `expires_at` | TEXT | Short expiry |
| `used_at` | TEXT | Nullable UTC |

An alternative is a signed, short-lived state cookie. Select one approach and document it before implementation.

### `admin_audit_events`

| Column | Type | Notes |
|---|---|---|
| `id` | TEXT | Primary key |
| `github_user_id` | TEXT | Actor |
| `action` | TEXT | e.g. project.created |
| `resource_type` | TEXT | e.g. project |
| `resource_id` | TEXT | Nullable |
| `created_at` | TEXT | UTC |
| `metadata_json` | TEXT | Minimal non-sensitive context |

Do not store OAuth access tokens, session secrets, or uploaded file contents in audit metadata.

## Indexes

Recommended:
- Unique index on `projects.slug`.
- Index on `(projects.status, projects.featured, projects.display_order)`.
- Index on `project_images(project_id, display_order)`.
- Index on `project_videos(project_id, display_order)`.
- Index on `project_video_links(project_id, display_order)`.
- Index on `admin_sessions(expires_at)`.

## Deletion behavior

Deleting a project through the admin API is a soft delete:
1. Set `deleted_at` and `deleted_by` on the project and record an audit event atomically in D1.
2. Preserve project content, image/video metadata, and R2 object references.
3. Exclude the project from public and ordinary administrator listings.
4. Allow an authenticated administrator to restore it by clearing the deletion metadata, preserving its status and publication timestamp.

No R2 deletion occurs during soft deletion or restoration, so media remains intact.

## Migration policy

- Number migrations sequentially.
- Never edit a migration that has already been applied in a shared environment.
- Test migrations against a disposable development database.
- Back up/export important production data before destructive schema changes.
