import type { MediaAssetRow } from '../types/database';

export async function insertMedia(db: D1Database, row: MediaAssetRow): Promise<void> {
  await db.prepare(`INSERT INTO media_assets
    (id, object_key, original_filename, mime_type, media_type, size_bytes, project_id, alt_text, display_order, is_thumbnail, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
    .bind(row.id, row.object_key, row.original_filename, row.mime_type, row.media_type, row.size_bytes, row.project_id, row.alt_text, row.display_order, row.is_thumbnail, row.created_at).run();
}

export async function listMedia(db: D1Database, search?: string, mediaType?: string): Promise<readonly MediaAssetRow[]> {
  const conditions = ['1 = 1']; const bindings: string[] = [];
  if (search) { conditions.push('(original_filename LIKE ? OR alt_text LIKE ?)'); const pattern = `%${search.replaceAll('%', '\\%').replaceAll('_', '\\_')}%`; bindings.push(pattern, pattern); }
  if (mediaType) { conditions.push('media_type = ?'); bindings.push(mediaType); }
  return db.prepare(`SELECT * FROM media_assets WHERE ${conditions.join(' AND ')} ORDER BY created_at DESC LIMIT 200`).bind(...bindings).all<MediaAssetRow>().then((r) => r.results);
}

export async function findMedia(db: D1Database, id: string): Promise<MediaAssetRow | null> {
  return db.prepare('SELECT * FROM media_assets WHERE id = ?').bind(id).first<MediaAssetRow>();
}

export async function associateMedia(db: D1Database, id: string, projectId: string | null, altText: string, order: number, thumbnail: boolean): Promise<boolean> {
  const statements: D1PreparedStatement[] = [];
  if (projectId !== null && thumbnail) {
    statements.push(db.prepare('UPDATE media_assets SET is_thumbnail = 0 WHERE project_id = ? AND media_type = \'image\'').bind(projectId));
    statements.push(db.prepare('UPDATE project_images SET is_thumbnail = 0 WHERE project_id = ?').bind(projectId));
  }
  statements.push(db.prepare(`UPDATE media_assets SET project_id = ?, alt_text = ?, display_order = ?, is_thumbnail = ? WHERE id = ?`)
    .bind(projectId, altText, order, thumbnail ? 1 : 0, id));
  const result = await db.batch(statements);
  return result[result.length - 1]?.meta.changes === 1;
}

export async function deleteMedia(db: D1Database, id: string): Promise<boolean> {
  const result = await db.prepare('DELETE FROM media_assets WHERE id = ? AND project_id IS NULL').bind(id).run();
  return result.meta.changes === 1;
}

export async function listMediaForProjects(db: D1Database, ids: readonly string[]): Promise<Map<string, MediaAssetRow[]>> {
  const map = new Map<string, MediaAssetRow[]>(); if (ids.length === 0) return map;
  const placeholders = ids.map(() => '?').join(',');
  const rows = await db.prepare(`SELECT * FROM media_assets WHERE project_id IN (${placeholders}) ORDER BY display_order ASC, created_at ASC`).bind(...ids).all<MediaAssetRow>();
  for (const row of rows.results) { if (!row.project_id) continue; const list = map.get(row.project_id) ?? []; list.push(row); map.set(row.project_id, list); }
  return map;
}
