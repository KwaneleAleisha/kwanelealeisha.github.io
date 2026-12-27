import type {
  ProjectImageRow,
  ProjectRow,
  ProjectVideoRow,
} from '../types/database';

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
  p.status,
  p.featured,
  p.display_order,
  p.created_at,
  p.updated_at,
  p.published_at,
  p.deleted_at,
  p.deleted_by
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
      AND p.deleted_at IS NULL
    LIMIT 1
  `;

  return db.prepare(sql).bind(slug).first<ProjectRow>();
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
