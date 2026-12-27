import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { MAX_PROJECT_IMAGES, MAX_PROJECT_VIDEOS } from '../src/config/constants';

const EXPECTED_TABLES = [
  'projects',
  'project_images',
  'project_videos',
  'admin_sessions',
  'oauth_states',
  'login_tickets',
  'admin_audit_events',
] as const;

const EXPECTED_INDEXES = [
  'idx_projects_slug',
  'idx_projects_status_featured_display_order',
  'idx_projects_category_status_display_order',
  'idx_projects_deleted_at',
  'idx_project_images_project_display_order',
  'idx_project_images_single_thumbnail',
  'idx_project_videos_project_display_order',
  'idx_admin_sessions_expires_at',
  'idx_admin_sessions_github_user_id',
  'idx_oauth_states_expires_at',
  'idx_login_tickets_expires_at',
  'idx_admin_audit_events_created_at',
  'idx_admin_audit_events_resource',
  'idx_admin_audit_events_github_user_id',
] as const;

async function clearTables(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM project_images'),
    env.DB.prepare('DELETE FROM project_videos'),
    env.DB.prepare('DELETE FROM projects'),
    env.DB.prepare('DELETE FROM admin_sessions'),
    env.DB.prepare('DELETE FROM oauth_states'),
    env.DB.prepare('DELETE FROM login_tickets'),
    env.DB.prepare('DELETE FROM admin_audit_events'),
  ]);
}

describe('D1 database migrations and constraints', () => {
  beforeEach(async () => {
    await clearTables();
  });

  it('creates all required tables and indexes via migrations', async () => {
    const tablesResult = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    ).all<{ name: string }>();
    const tableNames = new Set(tablesResult.results.map((row) => row.name));

    for (const table of EXPECTED_TABLES) {
      expect(tableNames.has(table)).toBe(true);
    }

    const indexesResult = await env.DB.prepare(
      "SELECT name FROM sqlite_master WHERE type = 'index'",
    ).all<{ name: string }>();
    const indexNames = new Set(indexesResult.results.map((row) => row.name));

    for (const index of EXPECTED_INDEXES) {
      expect(indexNames.has(index)).toBe(true);
    }
  });

  it('enforces unique project slugs', async () => {
    await env.DB.prepare(
      `INSERT INTO projects (id, title, slug, status)
       VALUES (?, ?, ?, ?)`,
    )
      .bind('proj-1', 'Portfolio One', 'portfolio-site', 'draft')
      .run();

    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, status)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-2', 'Portfolio Two', 'portfolio-site', 'draft')
        .run(),
    ).rejects.toThrow(/UNIQUE/i);
  });

  it('accepts valid draft and published statuses and rejects invalid statuses', async () => {
    await env.DB.prepare(
      `INSERT INTO projects (id, title, slug, status)
       VALUES (?, ?, ?, ?)`,
    )
      .bind('proj-draft', 'Draft Project', 'draft-project', 'draft')
      .run();

    await env.DB.prepare(
      `INSERT INTO projects (id, title, slug, status, published_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(
        'proj-pub',
        'Published Project',
        'published-project',
        'published',
        '2026-12-27T08:00:00.000Z',
      )
      .run();

    const { results } = await env.DB.prepare(
      'SELECT id, status FROM projects ORDER BY id',
    ).all<{ id: string; status: string }>();
    expect(results).toEqual([
      { id: 'proj-draft', status: 'draft' },
      { id: 'proj-pub', status: 'published' },
    ]);

    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, status)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-invalid', 'Invalid Project', 'invalid-project', 'archived')
        .run(),
    ).rejects.toThrow(/CHECK/i);
  });

  it('enforces boolean 0/1 and JSON array/object validity checks', async () => {
    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, featured)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-bool', 'Bad Featured', 'bad-featured', 2)
        .run(),
    ).rejects.toThrow(/CHECK/i);

    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, technologies_json)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-json-invalid', 'Bad JSON', 'bad-json', '{not-json}')
        .run(),
    ).rejects.toThrow(/CHECK/i);

    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, technologies_json)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-json-obj', 'Object JSON', 'obj-json', '{"a":1}')
        .run(),
    ).rejects.toThrow(/CHECK/i);

    await expect(
      env.DB.prepare(
        `INSERT INTO admin_audit_events (id, github_user_id, action, resource_type, metadata_json)
         VALUES (?, ?, ?, ?, ?)`,
      )
        .bind('evt-bad', '12345', 'project.created', 'project', '[]')
        .run(),
    ).rejects.toThrow(/CHECK/i);
  });

  it('enforces foreign keys and cascades deletes to images and videos while preserving audit events', async () => {
    await expect(
      env.DB.prepare(
        `INSERT INTO project_images (id, project_id, object_key, mime_type, size_bytes)
         VALUES (?, ?, ?, ?, ?)`,
      )
        .bind('img-orphan', 'missing-project', 'projects/missing/1.webp', 'image/webp', 1024)
        .run(),
    ).rejects.toThrow(/FOREIGN KEY/i);

    await expect(
      env.DB.prepare(
        `INSERT INTO project_videos (id, project_id, provider, embed_url)
         VALUES (?, ?, ?, ?)`,
      )
        .bind(
          'vid-orphan',
          'missing-project',
          'google_drive',
          'https://drive.google.com/file/d/example/preview',
        )
        .run(),
    ).rejects.toThrow(/FOREIGN KEY/i);

    await env.DB.prepare(
      `INSERT INTO projects (id, title, slug, status)
       VALUES (?, ?, ?, ?)`,
    )
      .bind('proj-cascade', 'Cascade Test', 'cascade-test', 'draft')
      .run();

    await env.DB.prepare(
      `INSERT INTO project_images (id, project_id, object_key, mime_type, size_bytes, is_thumbnail)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind('img-1', 'proj-cascade', 'projects/cascade/thumb.webp', 'image/webp', 2048, 1)
      .run();

    // Only one thumbnail per project is permitted.
    await expect(
      env.DB.prepare(
        `INSERT INTO project_images (id, project_id, object_key, mime_type, size_bytes, is_thumbnail)
         VALUES (?, ?, ?, ?, ?, ?)`,
      )
        .bind('img-2', 'proj-cascade', 'projects/cascade/thumb2.webp', 'image/webp', 2048, 1)
        .run(),
    ).rejects.toThrow(/UNIQUE/i);

    await env.DB.prepare(
      `INSERT INTO project_videos (id, project_id, provider, embed_url)
       VALUES (?, ?, ?, ?)`,
    )
      .bind(
        'vid-1',
        'proj-cascade',
        'google_drive',
        'https://drive.google.com/file/d/example/preview',
      )
      .run();

    await env.DB.prepare(
      `INSERT INTO admin_audit_events (id, github_user_id, action, resource_type, resource_id, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind('evt-1', '12345', 'project.created', 'project', 'proj-cascade', '{"slug":"cascade-test"}')
      .run();

    await env.DB.prepare('DELETE FROM projects WHERE id = ?')
      .bind('proj-cascade')
      .run();

    const imagesLeft = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM project_images WHERE project_id = ?',
    )
      .bind('proj-cascade')
      .first<{ count: number }>();
    const videosLeft = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM project_videos WHERE project_id = ?',
    )
      .bind('proj-cascade')
      .first<{ count: number }>();
    const auditsLeft = await env.DB.prepare(
      'SELECT COUNT(*) AS count FROM admin_audit_events WHERE resource_id = ?',
    )
      .bind('proj-cascade')
      .first<{ count: number }>();

    expect(imagesLeft?.count).toBe(0);
    expect(videosLeft?.count).toBe(0);
    expect(auditsLeft?.count).toBe(1);
  });

  it('keeps media count limits configured for application logic', () => {
    expect(MAX_PROJECT_IMAGES).toBe(7);
    expect(MAX_PROJECT_VIDEOS).toBe(2);
  });

  it('enforces non-empty soft-delete metadata when set', async () => {
    await env.DB.prepare(
      `INSERT INTO projects (id, title, slug, status, deleted_at, deleted_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        'proj-soft-del',
        'Soft Deleted',
        'soft-deleted',
        'published',
        '2026-12-27T10:00:00.000Z',
        '123456',
      )
      .run();

    const row = await env.DB.prepare(
      'SELECT deleted_at, deleted_by FROM projects WHERE id = ?',
    )
      .bind('proj-soft-del')
      .first<{ deleted_at: string | null; deleted_by: string | null }>();

    expect(row).toEqual({
      deleted_at: '2026-12-27T10:00:00.000Z',
      deleted_by: '123456',
    });

    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, deleted_at)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-bad-del-at', 'Bad Deleted At', 'bad-deleted-at', '   ')
        .run(),
    ).rejects.toThrow(/CHECK/i);

    await expect(
      env.DB.prepare(
        `INSERT INTO projects (id, title, slug, deleted_by)
         VALUES (?, ?, ?, ?)`,
      )
        .bind('proj-bad-del-by', 'Bad Deleted By', 'bad-deleted-by', '')
        .run(),
    ).rejects.toThrow(/CHECK/i);
  });
});
