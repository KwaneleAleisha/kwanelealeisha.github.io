import type {
  ProjectImageRow,
  ProjectRow,
  ProjectVideoRow,
  ProjectVideoLinkRow,
  AdminAuditEventRow,
} from '../types/database';
import {
  prepareAuditEventInsert,
  prepareConditionalAuditEventInsert,
} from './audit.repository';

export interface ProjectCursor {
  readonly featured: 0 | 1;
  readonly displayOrder: number;
  readonly id: string;
}

export interface ListPublishedProjectsParams {
  readonly category?: string;
  readonly technology?: string;
  readonly featured?: boolean;
  readonly limit: number;
  readonly cursor?: ProjectCursor;
}

const PROJECT_SELECT_COLUMNS = `
  p.id,
  p.title,
  p.slug,
  p.summary,
  p.description,
  p.purpose,
  p.significance,
  p.category,
  p.technologies_json,
  p.github_url,
  p.live_demo_url,
  CASE WHEN p.archived_at IS NOT NULL THEN 'archived' ELSE p.status END AS status,
  p.featured,
  p.display_order,
  p.created_at,
  p.updated_at,
  p.published_at,
  p.deleted_at,
  p.deleted_by
  ,p.archived_at
  ,p.archived_by
`;

const PROJECT_IMAGE_SELECT_COLUMNS = `
  id,
  project_id,
  object_key,
  alt_text,
  mime_type,
  size_bytes,
  display_order,
  is_thumbnail,
  created_at
`;

const PROJECT_VIDEO_SELECT_COLUMNS = `
  id,
  project_id,
  provider,
  embed_url,
  title,
  display_order,
  created_at
`;

export interface AdminProjectListParams {
  readonly limit: number;
  readonly offset: number;
  readonly includeDeleted: boolean;
  readonly search?: string;
  readonly status?: 'draft' | 'published' | 'archived';
  readonly category?: string;
  readonly featured?: boolean;
  readonly sort: 'createdAt' | 'displayOrder' | 'title' | 'featured';
  readonly direction: 'asc' | 'desc';
}

const ADMIN_SORT_COLUMNS = {
  createdAt: 'p.created_at',
  displayOrder: 'p.display_order',
  title: 'p.title',
  featured: 'p.featured',
} as const;

function buildPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

export async function listPublishedProjects(
  db: D1Database,
  params: ListPublishedProjectsParams,
): Promise<readonly ProjectRow[]> {
  const conditions: string[] = [
    "p.status = 'published'",
    'p.deleted_at IS NULL',
  ];
  const bindings: (string | number)[] = [];

  if (params.category !== undefined) {
    conditions.push('p.category = ?');
    bindings.push(params.category);
  }

  if (params.technology !== undefined) {
    conditions.push(
      'EXISTS (SELECT 1 FROM json_each(p.technologies_json) WHERE lower(value) = lower(?))',
    );
    bindings.push(params.technology);
  }

  if (params.featured !== undefined) {
    conditions.push('p.featured = ?');
    bindings.push(params.featured ? 1 : 0);
  }

  if (params.cursor !== undefined) {
    conditions.push(
      `(
        p.featured < ?
        OR (p.featured = ? AND p.display_order > ?)
        OR (p.featured = ? AND p.display_order = ? AND p.id > ?)
      )`,
    );
    bindings.push(
      params.cursor.featured,
      params.cursor.featured,
      params.cursor.displayOrder,
      params.cursor.featured,
      params.cursor.displayOrder,
      params.cursor.id,
    );
  }

  // Fetch one extra row to determine whether another page exists.
  const fetchLimit = params.limit + 1;
  bindings.push(fetchLimit);

  const sql = `
    SELECT ${PROJECT_SELECT_COLUMNS}
    FROM projects p
    WHERE ${conditions.join(' AND ')}
    ORDER BY p.featured DESC, p.display_order ASC, p.id ASC
    LIMIT ?
  `;

  const result = await db
    .prepare(sql)
    .bind(...bindings)
    .all<ProjectRow>();

  return result.results;
}

export async function findPublishedProjectBySlug(
  db: D1Database,
  slug: string,
): Promise<ProjectRow | null> {
  const sql = `
    SELECT ${PROJECT_SELECT_COLUMNS}
    FROM projects p
    WHERE p.slug = ?
      AND p.status = 'published'
      AND p.archived_at IS NULL
      AND p.deleted_at IS NULL
    LIMIT 1
  `;

  return db.prepare(sql).bind(slug).first<ProjectRow>();
}

export async function findAdminProjectById(
  db: D1Database,
  id: string,
  includeDeleted = false,
): Promise<ProjectRow | null> {
  const deletionCondition = includeDeleted ? '' : ' AND p.deleted_at IS NULL';
  return db
    .prepare(`SELECT ${PROJECT_SELECT_COLUMNS} FROM projects p WHERE p.id = ?${deletionCondition} LIMIT 1`)
    .bind(id)
    .first<ProjectRow>();
}

export async function listAdminProjects(
  db: D1Database,
  params: AdminProjectListParams,
): Promise<readonly ProjectRow[]> {
  const conditions = params.includeDeleted
    ? ['p.deleted_at IS NOT NULL']
    : ['p.deleted_at IS NULL'];
  const bindings: (string | number)[] = [];

  if (params.search !== undefined) {
    const pattern = `%${params.search.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_')}%`;
    conditions.push(`(
      p.title LIKE ? ESCAPE '\\' OR p.summary LIKE ? ESCAPE '\\' OR
      p.description LIKE ? ESCAPE '\\' OR p.purpose LIKE ? ESCAPE '\\' OR
      p.significance LIKE ? ESCAPE '\\' OR p.category LIKE ? ESCAPE '\\'
    )`);
    bindings.push(pattern, pattern, pattern, pattern, pattern, pattern);
  }
  if (params.status !== undefined) {
    conditions.push("CASE WHEN p.archived_at IS NOT NULL THEN 'archived' ELSE p.status END = ?");
    bindings.push(params.status);
  }
  if (params.category !== undefined) {
    conditions.push('p.category = ?');
    bindings.push(params.category);
  }
  if (params.featured !== undefined) {
    conditions.push('p.featured = ?');
    bindings.push(params.featured ? 1 : 0);
  }

  const column = ADMIN_SORT_COLUMNS[params.sort];
  const direction = params.direction.toUpperCase();
  bindings.push(params.limit + 1, params.offset);
  const result = await db
    .prepare(`SELECT ${PROJECT_SELECT_COLUMNS} FROM projects p WHERE ${conditions.join(' AND ')} ORDER BY ${column} ${direction}, p.id ASC LIMIT ? OFFSET ?`)
    .bind(...bindings)
    .all<ProjectRow>();
  return result.results;
}

export interface AdminProjectStatsRow {
  readonly total_active_projects: number;
  readonly published_projects: number;
  readonly draft_projects: number;
  readonly featured_projects: number;
  readonly deleted_projects: number;
}

export async function getAdminProjectStats(db: D1Database): Promise<AdminProjectStatsRow> {
  const row = await db
    .prepare(`SELECT
      SUM(CASE WHEN deleted_at IS NULL AND archived_at IS NULL THEN 1 ELSE 0 END) AS total_active_projects,
      SUM(CASE WHEN deleted_at IS NULL AND archived_at IS NULL AND status = 'published' THEN 1 ELSE 0 END) AS published_projects,
      SUM(CASE WHEN deleted_at IS NULL AND archived_at IS NULL AND status = 'draft' THEN 1 ELSE 0 END) AS draft_projects,
      SUM(CASE WHEN deleted_at IS NULL AND archived_at IS NULL AND featured = 1 THEN 1 ELSE 0 END) AS featured_projects,
      SUM(CASE WHEN deleted_at IS NOT NULL THEN 1 ELSE 0 END) AS deleted_projects
      FROM projects`)
    .first<AdminProjectStatsRow>();
  return row ?? {
    total_active_projects: 0,
    published_projects: 0,
    draft_projects: 0,
    featured_projects: 0,
    deleted_projects: 0,
  };
}

export async function insertProjectWithAudit(
  db: D1Database,
  row: ProjectRow,
  audit: AdminAuditEventRow,
  videoLinks: readonly ProjectVideoLinkRow[] = [],
): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db.prepare(`INSERT INTO projects
      (id, title, slug, summary, description, purpose, significance, category,
       technologies_json, github_url, live_demo_url, status, featured, display_order,
       created_at, updated_at, published_at, deleted_at, deleted_by, archived_at, archived_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(row.id, row.title, row.slug, row.summary, row.description, row.purpose,
        row.significance, row.category, row.technologies_json, row.github_url,
        row.live_demo_url, row.status === 'archived' ? 'draft' : row.status, row.featured, row.display_order,
        row.created_at, row.updated_at, row.published_at, row.deleted_at, row.deleted_by, row.archived_at, row.archived_by),
  ];
  statements.push(...videoLinks.map((link) => db.prepare(`INSERT INTO project_video_links
    (id, project_id, provider, video_url, video_id, embed_url, title, display_order, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(link.id, link.project_id, link.provider, link.video_url, link.video_id, link.embed_url, link.title, link.display_order, link.created_at)));
  statements.push(prepareAuditEventInsert(db, audit));
  await db.batch(statements);
}

export async function updateProjectWithAudit(
  db: D1Database,
  id: string,
  updates: Readonly<Record<string, string | number | null>>,
  audit: AdminAuditEventRow,
  videoLinks?: readonly ProjectVideoLinkRow[],
): Promise<boolean> {
  const allowedColumns = new Set([
    'title', 'slug', 'summary', 'description', 'purpose', 'significance',
    'category', 'technologies_json', 'github_url', 'live_demo_url', 'status',
    'featured', 'display_order', 'updated_at', 'published_at', 'deleted_at', 'deleted_by', 'archived_at', 'archived_by',
  ]);
  const entries = Object.entries(updates).filter(([column]) => allowedColumns.has(column));
  const assignments = entries.map(([column]) => `${column} = ?`);
  if (assignments.length === 0) return false;
  const bindings = entries.map(([, value]) => value);
  bindings.push(id);
  const statements: D1PreparedStatement[] = [
    db.prepare(`UPDATE projects SET ${assignments.join(', ')} WHERE id = ? AND deleted_at IS NULL`).bind(...bindings),
  ];
  if (videoLinks !== undefined) {
    statements.push(db.prepare('DELETE FROM project_video_links WHERE project_id = ?').bind(id));
    statements.push(...videoLinks.map((link) => db.prepare(`INSERT INTO project_video_links
      (id, project_id, provider, video_url, video_id, embed_url, title, display_order, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(link.id, link.project_id, link.provider, link.video_url, link.video_id, link.embed_url, link.title, link.display_order, link.created_at)));
  }
  statements.push(prepareConditionalAuditEventInsert(db, audit, id, String(updates.updated_at)));
  const result = await db.batch(statements);
  const mutation = result[0];
  return mutation?.meta.changes === 1;
}

export async function restoreProjectWithAudit(
  db: D1Database,
  id: string,
  updatedAt: string,
  audit: AdminAuditEventRow,
): Promise<boolean> {
  const result = await db.batch([
    db.prepare(`UPDATE projects
      SET deleted_at = NULL, deleted_by = NULL, updated_at = ?
      WHERE id = ? AND deleted_at IS NOT NULL`)
      .bind(updatedAt, id),
    prepareConditionalAuditEventInsert(db, audit, id, updatedAt),
  ]);
  return result[0]?.meta.changes === 1;
}

export async function permanentlyDeleteProject(
  db: D1Database,
  id: string,
  mediaAssetIds: readonly string[],
  audit: AdminAuditEventRow,
): Promise<boolean> {
  const mediaDelete = mediaAssetIds.length === 0
    ? db.prepare('SELECT 1').bind()
    : db.prepare(`DELETE FROM media_assets
        WHERE id IN (${buildPlaceholders(mediaAssetIds.length)})
          AND project_id IS NULL
          AND NOT EXISTS (SELECT 1 FROM projects WHERE id = ?)`)
      .bind(...mediaAssetIds, id);
  const result = await db.batch([
    db.prepare('DELETE FROM projects WHERE id = ? AND deleted_at IS NOT NULL').bind(id),
    db.prepare(`INSERT INTO admin_audit_events
      (id, github_user_id, action, resource_type, resource_id, outcome, created_at, metadata_json)
      SELECT ?, ?, ?, ?, ?, ?, ?, ?
      WHERE changes() = 1`)
      .bind(audit.id, audit.github_user_id, audit.action, audit.resource_type, audit.resource_id, audit.outcome, audit.created_at, audit.metadata_json),
    mediaDelete,
  ]);
  return (result[0]?.meta.changes ?? 0) > 0;
}

export async function listProjectImagesByProjectIds(
  db: D1Database,
  projectIds: readonly string[],
): Promise<Map<string, ProjectImageRow[]>> {
  const grouped = new Map<string, ProjectImageRow[]>();
  if (projectIds.length === 0) {
    return grouped;
  }

  const sql = `
    SELECT ${PROJECT_IMAGE_SELECT_COLUMNS}
    FROM project_images
    WHERE project_id IN (${buildPlaceholders(projectIds.length)})
    ORDER BY project_id ASC, display_order ASC, id ASC
  `;

  const result = await db
    .prepare(sql)
    .bind(...projectIds)
    .all<ProjectImageRow>();

  for (const row of result.results) {
    const existing = grouped.get(row.project_id);
    if (existing !== undefined) {
      existing.push(row);
    } else {
      grouped.set(row.project_id, [row]);
    }
  }

  return grouped;
}

export async function listProjectVideosByProjectIds(
  db: D1Database,
  projectIds: readonly string[],
): Promise<Map<string, ProjectVideoRow[]>> {
  const grouped = new Map<string, ProjectVideoRow[]>();
  if (projectIds.length === 0) {
    return grouped;
  }

  const sql = `
    SELECT ${PROJECT_VIDEO_SELECT_COLUMNS}
    FROM project_videos
    WHERE project_id IN (${buildPlaceholders(projectIds.length)})
    ORDER BY project_id ASC, display_order ASC, id ASC
  `;

  const result = await db
    .prepare(sql)
    .bind(...projectIds)
    .all<ProjectVideoRow>();

  for (const row of result.results) {
    const existing = grouped.get(row.project_id);
    if (existing !== undefined) {
      existing.push(row);
    } else {
      grouped.set(row.project_id, [row]);
    }
  }

  return grouped;
}

export async function listProjectVideoLinksByProjectIds(
  db: D1Database,
  projectIds: readonly string[],
): Promise<Map<string, ProjectVideoLinkRow[]>> {
  const grouped = new Map<string, ProjectVideoLinkRow[]>();
  if (projectIds.length === 0) return grouped;
  const result = await db.prepare(`SELECT id, project_id, provider, video_url, video_id, embed_url, title, display_order, created_at
    FROM project_video_links
    WHERE project_id IN (${buildPlaceholders(projectIds.length)})
    ORDER BY project_id ASC, display_order ASC, id ASC`).bind(...projectIds).all<ProjectVideoLinkRow>();
  for (const row of result.results) {
    const existing = grouped.get(row.project_id);
    if (existing) existing.push(row);
    else grouped.set(row.project_id, [row]);
  }
  return grouped;
}
