import { findAdminProjectById } from '../repositories/project.repository';
import { associateMedia, deleteMedia, findMedia, insertMedia, listMedia, listMediaForProjects } from '../repositories/media.repository';
import type { MediaAssetRow } from '../types/database';
import type { Env } from '../types/env';
import { HttpError } from '../utils/http-error';
import { generateId } from '../utils/ids';
import { nowUtcIso } from '../utils/timestamps';

const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const ALLOWED: Record<string, 'image' | 'video'> = { 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/gif': 'image', 'video/mp4': 'video', 'video/webm': 'video' };

export function publicMediaKey(id: string): string { return id; }

export async function uploadMedia(env: Env, file: File): Promise<MediaAssetRow> {
  if (!env.MEDIA) throw HttpError.serviceUnavailable('Media storage is not configured.');
  const mediaType = ALLOWED[file.type];
  if (!mediaType) throw HttpError.badRequest('Unsupported media type.');
  const max = mediaType === 'image' ? MAX_IMAGE_BYTES : MAX_VIDEO_BYTES;
  if (file.size <= 0 || file.size > max) throw HttpError.badRequest('Media file exceeds the configured size limit.');
  const id = generateId(); const key = `media/${id}/${file.name.replace(/[^A-Za-z0-9._-]/g, '_')}`;
  await env.MEDIA.put(key, file.stream(), { httpMetadata: { contentType: file.type, contentDisposition: `inline; filename="${file.name.replace(/[^A-Za-z0-9._-]/g, '_')}"` } });
  const row: MediaAssetRow = { id, object_key: key, original_filename: file.name.slice(0, 255), mime_type: file.type, media_type: mediaType, size_bytes: file.size, project_id: null, alt_text: '', display_order: 0, is_thumbnail: 0, created_at: nowUtcIso() };
  try { await insertMedia(env.DB, row); } catch (error) { await env.MEDIA.delete(key); throw error; }
  return row;
}

export async function listMediaData(env: Env, search?: string, mediaType?: string): Promise<readonly MediaAssetRow[]> { if (mediaType && !['image', 'video'].includes(mediaType)) throw HttpError.badRequest('Invalid media type.'); return listMedia(env.DB, search, mediaType); }
export async function associateMediaWithProject(env: Env, id: string, projectId: string | null, altText: string, order: number, thumbnail: boolean): Promise<MediaAssetRow> { if (projectId !== null && !(await findAdminProjectById(env.DB, projectId))) throw HttpError.notFound('Project not found.'); const media = await findMedia(env.DB, id); if (!media) throw HttpError.notFound('Media not found.'); if (thumbnail && media.media_type !== 'image') throw HttpError.badRequest('Only images can be project thumbnails.'); if (!(await associateMedia(env.DB, id, projectId, altText.slice(0, 500), order, thumbnail && projectId !== null))) throw HttpError.notFound('Media not found.'); const updated = await findMedia(env.DB, id); if (!updated) throw HttpError.notFound('Media not found.'); return updated; }
export async function removeMedia(env: Env, id: string): Promise<void> { const media = await findMedia(env.DB, id); if (!media) throw HttpError.notFound('Media not found.'); if (!(await deleteMedia(env.DB, id))) throw HttpError.conflict('Media is still associated with a project.'); if (env.MEDIA) await env.MEDIA.delete(media.object_key); }
export async function getPublicMedia(env: Env, id: string): Promise<{ objectKey: string; mimeType: string; size: number }> { const row = await findMedia(env.DB, id); if (!row?.project_id) throw HttpError.notFound('Media not found.'); const project = await findAdminProjectById(env.DB, row.project_id); if (project?.status !== 'published' || project.deleted_at !== null || project.archived_at !== null) throw HttpError.notFound('Media not found.'); return { objectKey: row.object_key, mimeType: row.mime_type, size: row.size_bytes }; }
export { listMediaForProjects };
