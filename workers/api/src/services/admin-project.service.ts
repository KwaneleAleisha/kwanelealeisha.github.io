import {
  findAdminProjectById,
  getAdminProjectStats,
  insertProjectWithAudit,
  listAdminProjects,
  listProjectImagesByProjectIds,
  listProjectVideosByProjectIds,
  listProjectVideoLinksByProjectIds,
  permanentlyDeleteProject,
  restoreProjectWithAudit,
  updateProjectWithAudit,
  type AdminProjectListParams,
} from '../repositories/project.repository';
import type {
  ApiErrorDetail,
  AdminProject,
  AdminProjectImage,
  AdminProjectVideo,
  AdminProjectsListData,
  AdminProjectStatsData,
} from '../types/api';
import type {
  AdminAuditEventRow,
  ProjectImageRow,
  ProjectRow,
  ProjectStatus,
  ProjectVideoRow,
  ProjectVideoLinkRow,
} from '../types/database';
import type { Env } from '../types/env';
import { HttpError } from '../utils/http-error';
import { generateId } from '../utils/ids';
import { nowUtcIso } from '../utils/timestamps';
import { buildPublicMediaUrl, parseTechnologiesJson } from './project.service';
import { listMediaForProjects } from '../repositories/media.repository';

const MAX_TEXT_LENGTH = 10_000;
const MAX_TITLE_LENGTH = 300;
const MAX_CATEGORY_LENGTH = 200;
const MAX_URL_LENGTH = 2_048;
const MAX_TECHNOLOGY_LENGTH = 100;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;
const ALLOWED_CREATE_FIELDS = new Set([
  'title', 'summary', 'description', 'purpose', 'significance', 'category',
  'technologies', 'githubUrl', 'liveDemoUrl', 'featured', 'displayOrder', 'status',
  'videoLinks',
]);
const ALLOWED_UPDATE_FIELDS = new Set([
  ...ALLOWED_CREATE_FIELDS,
  'slug',
]);

interface ProjectInput {
  readonly title: string;
  readonly summary: string;
  readonly description: string;
  readonly purpose: string;
  readonly significance: string;
  readonly category: string;
  readonly technologies: readonly string[];
  readonly githubUrl: string | null;
  readonly liveDemoUrl: string | null;
  readonly featured: boolean;
  readonly displayOrder: number;
  readonly status: ProjectStatus;
  readonly videoLinks: readonly ProjectVideoLinkInput[];
}

interface ProjectVideoLinkInput {
  readonly provider: 'youtube' | 'vimeo';
  readonly videoUrl: string;
  readonly videoId: string;
  readonly embedUrl: string;
  readonly title: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

async function readBody(request: Request): Promise<Record<string, unknown>> {
  let parsed: unknown;
  try {
    parsed = await request.json();
  } catch {
    throw HttpError.badRequest('Request body must be valid JSON.');
  }
  if (!isRecord(parsed)) throw HttpError.badRequest('Request body must be a JSON object.');
  return parsed;
}

function validateFields(body: Record<string, unknown>, allowed: ReadonlySet<string>): void {
  const unknown = Object.keys(body).filter((key) => !allowed.has(key));
  if (unknown.length > 0) {
    throw HttpError.badRequest('Request contains unsupported fields.', unknown.map((field) => ({ field, message: 'This field is not supported.' })));
  }
}

function textValue(body: Record<string, unknown>, field: string, required: boolean, maxLength: number): string {
  const value = body[field];
  if (value === undefined && !required) return '';
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > maxLength) {
    throw HttpError.badRequest('Invalid project field.', [{ field, message: `Must be a non-empty string of at most ${String(maxLength)} characters.` }]);
  }
  return value.trim();
}

function optionalUrl(body: Record<string, unknown>, field: string): string | null {
  const value = body[field];
  if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) return null;
  if (typeof value !== 'string' || value.trim().length > MAX_URL_LENGTH) {
    throw HttpError.badRequest('Invalid project URL.', [{ field, message: 'Must be a valid HTTP or HTTPS URL.' }]);
  }
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') throw new Error('protocol');
  } catch {
    throw HttpError.badRequest('Invalid project URL.', [{ field, message: 'Must be a valid HTTP or HTTPS URL.' }]);
  }
  return value.trim();
}

function parseVideoLink(value: unknown, index: number): ProjectVideoLinkInput {
  if (!isRecord(value) || typeof value.url !== 'string' || value.url.trim().length === 0) {
    throw HttpError.badRequest('Invalid video links.', [{ field: `videoLinks.${String(index)}.url`, message: 'Must be a YouTube or Vimeo URL.' }]);
  }
  const rawUrl = value.url.trim();
  let parsed: URL;
  try { parsed = new URL(rawUrl); } catch { throw HttpError.badRequest('Invalid video links.', [{ field: `videoLinks.${String(index)}.url`, message: 'Must be a valid URL.' }]); }
  if (parsed.protocol !== 'https:') throw HttpError.badRequest('Invalid video links.', [{ field: `videoLinks.${String(index)}.url`, message: 'Must use HTTPS.' }]);
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 'youtu.be' && host !== 'youtube.com' && host !== 'm.youtube.com' && host !== 'vimeo.com') throw HttpError.badRequest('Invalid video links.', [{ field: `videoLinks.${String(index)}.url`, message: 'Only YouTube and Vimeo links are supported.' }]);
  const provider: 'youtube' | 'vimeo' = host === 'vimeo.com' ? 'vimeo' : 'youtube';
  const videoId = host === 'youtu.be'
    ? parsed.pathname.split('/').filter(Boolean).find((part) => part.length > 0) ?? ''
    : host === 'youtube.com' || host === 'm.youtube.com'
      ? parsed.searchParams.get('v') ?? (/^\/shorts\/([^/]+)/.exec(parsed.pathname)?.[1] ?? /^\/embed\/([^/]+)/.exec(parsed.pathname)?.[1] ?? '')
      : parsed.pathname.split('/').filter(Boolean).find((part) => /^\d+$/.test(part)) ?? '';
  if (!/^[A-Za-z0-9_-]+$/.test(videoId)) throw HttpError.badRequest('Invalid video links.', [{ field: `videoLinks.${String(index)}.url`, message: 'The video identifier is invalid.' }]);
  const title = value.title === undefined || value.title === null || value.title === '' ? null : typeof value.title === 'string' && value.title.trim().length <= 200 ? value.title.trim() : null;
  if (value.title !== undefined && value.title !== null && value.title !== '' && title === null) throw HttpError.badRequest('Invalid video links.', [{ field: `videoLinks.${String(index)}.title`, message: 'Must be at most 200 characters.' }]);
  return { provider, videoUrl: rawUrl, videoId, embedUrl: provider === 'youtube' ? `https://www.youtube-nocookie.com/embed/${videoId}` : `https://player.vimeo.com/video/${videoId}`, title };
}

function videoLinksValue(body: Record<string, unknown>, existing?: readonly ProjectVideoLinkInput[]): readonly ProjectVideoLinkInput[] {
  if (body.videoLinks === undefined) return existing ?? [];
  if (!Array.isArray(body.videoLinks)) throw HttpError.badRequest('Invalid video links.', [{ field: 'videoLinks', message: 'Must be an array.' }]);
  return body.videoLinks.map((value, index) => parseVideoLink(value, index));
}

function technologiesValue(body: Record<string, unknown>, required: boolean): readonly string[] {
  const value = body.technologies;
  if (value === undefined && !required) return [];
  if (!Array.isArray(value) || value.length === 0 || value.some((item) => typeof item !== 'string' || item.trim().length === 0 || item.trim().length > MAX_TECHNOLOGY_LENGTH)) {
    throw HttpError.badRequest('Invalid technologies.', [{ field: 'technologies', message: 'Must be a non-empty array of non-empty strings.' }]);
  }
  return value.map((item) => (item as string).trim());
}

function booleanValue(body: Record<string, unknown>, field: string, fallback: boolean): boolean {
  const value = body[field];
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') throw HttpError.badRequest('Invalid project field.', [{ field, message: 'Must be a boolean.' }]);
  return value;
}

function orderValue(body: Record<string, unknown>, fallback: number): number {
  const value = body.displayOrder;
  if (value === undefined) return fallback;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) throw HttpError.badRequest('Invalid display order.', [{ field: 'displayOrder', message: 'Must be a non-negative integer.' }]);
  return value;
}

function statusValue(body: Record<string, unknown>, fallback: ProjectStatus): ProjectStatus {
  const value = body.status;
  if (value === undefined) return fallback;
  if (value !== 'draft' && value !== 'published' && value !== 'archived') throw HttpError.badRequest('Invalid project status.', [{ field: 'status', message: 'Must be draft, published, or archived.' }]);
  return value;
}

function slugify(title: string): string {
  const slug = title.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, MAX_SLUG_LENGTH).replace(/-+$/g, '');
  if (!SLUG_PATTERN.test(slug)) throw HttpError.badRequest('Title cannot produce a valid slug.', [{ field: 'title', message: 'Use letters or numbers to create a slug.' }]);
  return slug;
}

function validSlug(value: string): string {
  const slug = value.trim().toLowerCase();
  if (!SLUG_PATTERN.test(slug) || slug.length > MAX_SLUG_LENGTH) throw HttpError.badRequest('Invalid slug.', [{ field: 'slug', message: 'Must contain lowercase letters, numbers, and single hyphens.' }]);
  return slug;
}

function audit(githubUserId: string, action: string, resourceId: string, metadata: Record<string, unknown>): AdminAuditEventRow {
  return {
    id: generateId(), github_user_id: githubUserId, action, resource_type: 'project', resource_id: resourceId,
    outcome: 'success', created_at: nowUtcIso(), metadata_json: JSON.stringify(metadata),
  };
}

function mapImage(row: ProjectImageRow): AdminProjectImage {
  return { id: row.id, objectKey: row.object_key, url: buildPublicMediaUrl(row.object_key), altText: row.alt_text, mimeType: row.mime_type, sizeBytes: row.size_bytes, displayOrder: row.display_order, isThumbnail: row.is_thumbnail === 1, createdAt: row.created_at };
}
function mapVideo(row: ProjectVideoRow): AdminProjectVideo {
  return { id: row.id, provider: row.provider, embedUrl: row.embed_url, title: row.title, displayOrder: row.display_order, createdAt: row.created_at };
}
function mapVideoLink(row: ProjectVideoLinkRow): AdminProjectVideo {
  return { id: row.id, provider: row.provider, url: row.video_url, embedUrl: row.embed_url, title: row.title, displayOrder: row.display_order, createdAt: row.created_at };
}
function mapProject(row: ProjectRow, images: readonly ProjectImageRow[], videos: readonly ProjectVideoRow[], videoLinks: readonly ProjectVideoLinkRow[] = []): AdminProject {
  const mappedImages = images.map(mapImage);
  return { id: row.id, title: row.title, slug: row.slug, summary: row.summary, description: row.description, purpose: row.purpose, significance: row.significance, category: row.category, technologies: parseTechnologiesJson(row.technologies_json), githubUrl: row.github_url, liveDemoUrl: row.live_demo_url, status: row.status, featured: row.featured === 1, displayOrder: row.display_order, thumbnail: mappedImages.find((image) => image.isThumbnail) ?? null, images: mappedImages, videos: [...videos.map(mapVideo), ...videoLinks.map(mapVideoLink)].sort((left, right) => left.displayOrder - right.displayOrder), createdAt: row.created_at, updatedAt: row.updated_at, publishedAt: row.published_at, deletedAt: row.deleted_at, deletedBy: row.deleted_by, archivedAt: row.archived_at ?? null, archivedBy: row.archived_by ?? null };
}

async function loadProject(env: Env, id: string, includeDeleted = false): Promise<AdminProject> {
  const row = await findAdminProjectById(env.DB, id, includeDeleted);
  if (row === null) throw HttpError.notFound('Project not found.');
  const [images, videos, videoLinks] = await Promise.all([listProjectImagesByProjectIds(env.DB, [id]), listProjectVideosByProjectIds(env.DB, [id]), listProjectVideoLinksByProjectIds(env.DB, [id])]);
  return mapProject(row, images.get(id) ?? [], videos.get(id) ?? [], videoLinks.get(id) ?? []);
}

function parseListParams(searchParams: URLSearchParams): AdminProjectListParams {
  const details: ApiErrorDetail[] = [];
  const rawLimit = searchParams.get('limit') ?? '20';
  const rawOffset = searchParams.get('offset') ?? '0';
  const limit = /^\d+$/.test(rawLimit) ? Number(rawLimit) : 0;
  const offset = /^\d+$/.test(rawOffset) ? Number(rawOffset) : -1;
  if (limit < 1 || limit > 50) details.push({ field: 'limit', message: 'Must be an integer between 1 and 50.' });
  if (offset < 0) details.push({ field: 'offset', message: 'Must be a non-negative integer.' });
  const sort = searchParams.get('sort') ?? 'createdAt';
  if (!['createdAt', 'displayOrder', 'title', 'featured'].includes(sort)) details.push({ field: 'sort', message: 'Unsupported sort field.' });
  const direction = (searchParams.get('order') ?? 'desc').toLowerCase();
  if (direction !== 'asc' && direction !== 'desc') details.push({ field: 'order', message: 'Must be asc or desc.' });
  const rawStatus = searchParams.get('status');
  const status: 'draft' | 'published' | 'archived' | undefined = rawStatus === 'draft' || rawStatus === 'published' || rawStatus === 'archived' ? rawStatus : undefined;
  if (rawStatus !== null && status === undefined) details.push({ field: 'status', message: 'Must be draft, published, or archived.' });
  const featured = searchParams.get('featured');
  let featuredValue: boolean | undefined;
  if (featured !== null) {
    if (featured === 'true' || featured === '1') featuredValue = true;
    else if (featured === 'false' || featured === '0') featuredValue = false;
    else details.push({ field: 'featured', message: 'Must be true, false, 1, or 0.' });
  }
  const search = searchParams.get('search')?.trim();
  const category = searchParams.get('category')?.trim();
  const rawDeleted = searchParams.get('deleted');
  let includeDeleted = false;
  if (rawDeleted !== null) {
    if (rawDeleted === 'true') includeDeleted = true;
    else if (rawDeleted !== 'false') details.push({ field: 'deleted', message: 'Must be true or false.' });
  }
  if (search !== undefined && search.length > MAX_TEXT_LENGTH) details.push({ field: 'search', message: 'Search is too long.' });
  if (category !== undefined && category.length > MAX_CATEGORY_LENGTH) details.push({ field: 'category', message: 'Category is too long.' });
  if (details.length > 0) throw HttpError.badRequest('Invalid query parameters.', details);
  return { limit, offset, includeDeleted, sort: sort as AdminProjectListParams['sort'], direction: direction as AdminProjectListParams['direction'], ...(search ? { search } : {}), ...(category ? { category } : {}), ...(status ? { status } : {}), ...(featuredValue !== undefined ? { featured: featuredValue } : {}) };
}

export async function archiveAdminProject(env: Env, githubUserId: string, id: string): Promise<AdminProject> {
  const existing = await findAdminProjectById(env.DB, id);
  if (existing === null) throw HttpError.notFound('Project not found.');
  const now = nowUtcIso();
  const ok = await updateProjectWithAudit(env.DB, id, { archived_at: now, archived_by: githubUserId, updated_at: now }, audit(githubUserId, 'project.archived', id, {}));
  if (!ok) throw HttpError.notFound('Project not found.');
  return loadProject(env, id);
}

export async function restoreArchivedProject(env: Env, githubUserId: string, id: string): Promise<AdminProject> {
  const existing = await findAdminProjectById(env.DB, id);
  if (existing === null) throw HttpError.notFound('Project not found.');
  if (existing.status !== 'archived') throw HttpError.conflict('Project is not archived.');
  const now = nowUtcIso();
  const ok = await updateProjectWithAudit(env.DB, id, { archived_at: null, archived_by: null, updated_at: now }, audit(githubUserId, 'project.unarchived', id, {}));
  if (!ok) throw HttpError.notFound('Project not found.');
  return loadProject(env, id);
}

export async function listAdminProjectData(env: Env, searchParams: URLSearchParams): Promise<AdminProjectsListData> {
  const params = parseListParams(searchParams);
  const rows = await listAdminProjects(env.DB, params);
  const hasMore = rows.length > params.limit;
  const page = hasMore ? rows.slice(0, params.limit) : rows;
  const [images, videos, videoLinks] = await Promise.all([listProjectImagesByProjectIds(env.DB, page.map((row) => row.id)), listProjectVideosByProjectIds(env.DB, page.map((row) => row.id)), listProjectVideoLinksByProjectIds(env.DB, page.map((row) => row.id))]);
  return { items: page.map((row) => mapProject(row, images.get(row.id) ?? [], videos.get(row.id) ?? [], videoLinks.get(row.id) ?? [])), pagination: { limit: params.limit, offset: params.offset, hasMore } };
}

export async function getAdminProjectStatsData(env: Env): Promise<AdminProjectStatsData> {
  const stats = await getAdminProjectStats(env.DB);
  return {
    totalActiveProjects: stats.total_active_projects,
    publishedProjects: stats.published_projects,
    draftProjects: stats.draft_projects,
    featuredProjects: stats.featured_projects,
    deletedProjects: stats.deleted_projects,
  };
}

export async function getAdminProject(env: Env, id: string): Promise<AdminProject> { return loadProject(env, id, true); }

function buildInput(body: Record<string, unknown>, existing?: ProjectRow, existingVideoLinks: readonly ProjectVideoLinkInput[] = []): ProjectInput {
  const title = textValue(body, 'title', existing === undefined, MAX_TITLE_LENGTH);
  const summary = textValue(body, 'summary', existing === undefined, MAX_TEXT_LENGTH);
  const description = textValue(body, 'description', existing === undefined, MAX_TEXT_LENGTH);
  const purpose = textValue(body, 'purpose', existing === undefined, MAX_TEXT_LENGTH);
  const significance = textValue(body, 'significance', existing === undefined, MAX_TEXT_LENGTH);
  const category = textValue(body, 'category', existing === undefined, MAX_CATEGORY_LENGTH);
  return {
    title: title.length > 0 ? title : existing?.title ?? '',
    summary: summary.length > 0 ? summary : existing?.summary ?? '',
    description: description.length > 0 ? description : existing?.description ?? '',
    purpose: purpose.length > 0 ? purpose : existing?.purpose ?? '',
    significance: significance.length > 0 ? significance : existing?.significance ?? '',
    category: category.length > 0 ? category : existing?.category ?? '',
    technologies: body.technologies === undefined && existing !== undefined ? parseTechnologiesJson(existing.technologies_json) : technologiesValue(body, true),
    githubUrl: body.githubUrl === undefined && existing !== undefined ? existing.github_url : optionalUrl(body, 'githubUrl'),
    liveDemoUrl: body.liveDemoUrl === undefined && existing !== undefined ? existing.live_demo_url : optionalUrl(body, 'liveDemoUrl'),
    featured: booleanValue(body, 'featured', existing?.featured === 1),
    displayOrder: orderValue(body, existing?.display_order ?? 0),
    status: statusValue(body, existing?.status ?? 'draft'),
    videoLinks: videoLinksValue(body, existing === undefined ? undefined : existingVideoLinks),
  };
}

function projectRowFromInput(input: ProjectInput, id: string, slug: string, createdAt: string): ProjectRow {
  return { id, title: input.title, slug, summary: input.summary, description: input.description, purpose: input.purpose, significance: input.significance, category: input.category, technologies_json: JSON.stringify(input.technologies), github_url: input.githubUrl, live_demo_url: input.liveDemoUrl, status: input.status, featured: input.featured ? 1 : 0, display_order: input.displayOrder, created_at: createdAt, updated_at: createdAt, published_at: input.status === 'published' ? createdAt : null, deleted_at: null, deleted_by: null, archived_at: input.status === 'archived' ? createdAt : null, archived_by: input.status === 'archived' ? '' : null };
}

function videoLinkRows(projectId: string, links: readonly ProjectVideoLinkInput[], createdAt: string): readonly ProjectVideoLinkRow[] {
  return links.map((link, index) => ({ id: generateId(), project_id: projectId, provider: link.provider, video_url: link.videoUrl, video_id: link.videoId, embed_url: link.embedUrl, title: link.title, display_order: index, created_at: createdAt }));
}

function videoLinkInputs(rows: readonly ProjectVideoLinkRow[]): readonly ProjectVideoLinkInput[] {
  return rows.map((row) => ({ provider: row.provider, videoUrl: row.video_url, videoId: row.video_id, embedUrl: row.embed_url, title: row.title }));
}

function isUniqueError(error: unknown): boolean { return error instanceof Error && /unique|constraint/i.test(error.message); }

export async function createAdminProject(env: Env, githubUserId: string, body: Record<string, unknown>): Promise<AdminProject> {
  validateFields(body, ALLOWED_CREATE_FIELDS);
  const input = buildInput(body);
  const now = nowUtcIso();
  const row = projectRowFromInput(input, generateId(), slugify(input.title), now);
  const links = videoLinkRows(row.id, input.videoLinks, now);
  if (row.status === 'published') assertPublishable(row);
  try { await insertProjectWithAudit(env.DB, row, audit(githubUserId, 'project.created', row.id, { status: row.status }), links); }
  catch (error) { if (isUniqueError(error)) throw HttpError.conflict('A project with this slug already exists.'); throw error; }
  return mapProject(row, [], [], links);
}

export async function updateAdminProject(env: Env, githubUserId: string, id: string, body: Record<string, unknown>): Promise<AdminProject> {
  validateFields(body, ALLOWED_UPDATE_FIELDS);
  if (Object.keys(body).length === 0) throw HttpError.badRequest('At least one project field is required.');
  if ('status' in body) throw HttpError.badRequest('Use the publish or unpublish endpoint to change project status.');
  const existing = await findAdminProjectById(env.DB, id);
  if (existing === null) throw HttpError.notFound('Project not found.');
  const existingVideoLinks = (await listProjectVideoLinksByProjectIds(env.DB, [id])).get(id) ?? [];
  const input = buildInput(body, existing, videoLinkInputs(existingVideoLinks));
  if (body.slug !== undefined && typeof body.slug !== 'string') throw HttpError.badRequest('Invalid slug.', [{ field: 'slug', message: 'Must be a string.' }]);
  const slug = body.slug === undefined ? ('title' in body ? slugify(input.title) : existing.slug) : validSlug(body.slug);
  const updates: Record<string, string | number | null> = {};
  for (const field of ['title', 'summary', 'description', 'purpose', 'significance', 'category'] as const) if (field in body) updates[field] = input[field];
  if ('technologies' in body) updates.technologies_json = JSON.stringify(input.technologies);
  if ('githubUrl' in body) updates.github_url = input.githubUrl;
  if ('liveDemoUrl' in body) updates.live_demo_url = input.liveDemoUrl;
  if ('featured' in body) updates.featured = input.featured ? 1 : 0;
  if ('displayOrder' in body) updates.display_order = input.displayOrder;
  if ('title' in body || 'slug' in body) updates.slug = slug;
  updates.updated_at = nowUtcIso();
  const updatedAt = updates.updated_at;
  const nextVideoLinks = body.videoLinks === undefined ? undefined : videoLinkRows(id, input.videoLinks, updatedAt);
  try {
    const updated = await updateProjectWithAudit(env.DB, id, updates, audit(githubUserId, 'project.updated', id, { fields: Object.keys(updates).filter((field) => field !== 'updated_at') }), nextVideoLinks);
    if (!updated) throw HttpError.notFound('Project not found.');
  }
  catch (error) { if (error instanceof HttpError) throw error; if (isUniqueError(error)) throw HttpError.conflict('A project with this slug already exists.'); throw error; }
  return loadProject(env, id);
}

function assertPublishable(row: ProjectRow): void {
  const required = [row.title, row.summary, row.description, row.purpose, row.significance, row.category];
  if (required.some((value) => value.trim().length === 0) || parseTechnologiesJson(row.technologies_json).length === 0) throw HttpError.badRequest('Project is missing required publishing fields.');
}

export async function changeProjectPublication(env: Env, githubUserId: string, id: string, publish: boolean): Promise<AdminProject> {
  const existing = await findAdminProjectById(env.DB, id);
  if (existing === null) throw HttpError.notFound('Project not found.');
  if (existing.archived_at !== null) throw HttpError.conflict('Unarchive the project before changing publication status.');
  if (publish) assertPublishable(existing);
  if ((publish && existing.status === 'published') || (!publish && existing.status === 'draft')) return loadProject(env, id);
  const now = nowUtcIso();
  const updates: Record<string, string | number | null> = { status: publish ? 'published' : 'draft', published_at: publish ? now : null, updated_at: now };
  const action = publish ? 'project.published' : 'project.unpublished';
  if (!(await updateProjectWithAudit(env.DB, id, updates, audit(githubUserId, action, id, { status: publish ? 'published' : 'draft' })))) throw HttpError.notFound('Project not found.');
  return loadProject(env, id);
}

export async function deleteAdminProject(env: Env, githubUserId: string, id: string): Promise<void> {
  const existing = await findAdminProjectById(env.DB, id);
  if (existing === null) throw HttpError.notFound('Project not found.');
  const now = nowUtcIso();
  if (!(await updateProjectWithAudit(env.DB, id, { deleted_at: now, deleted_by: githubUserId, updated_at: now }, audit(githubUserId, 'project.deleted', id, {})))) throw HttpError.notFound('Project not found.');
}

export async function restoreAdminProject(env: Env, githubUserId: string, id: string): Promise<AdminProject> {
  const existing = await findAdminProjectById(env.DB, id, true);
  if (existing === null) throw HttpError.notFound('Project not found.');
  if (existing.deleted_at === null) throw HttpError.conflict('Project is not deleted.');
  const updatedAt = nowUtcIso();
  const restored = await restoreProjectWithAudit(
    env.DB,
    id,
    updatedAt,
    audit(githubUserId, 'project.restored', id, {}),
  );
  if (!restored) throw HttpError.notFound('Project not found.');
  return loadProject(env, id);
}

export async function permanentlyDeleteAdminProject(env: Env, githubUserId: string, id: string): Promise<void> {
  const existing = await findAdminProjectById(env.DB, id, true);
  if (existing === null || existing.deleted_at === null) throw HttpError.notFound('Project not found in trash.');
  const [mediaAssets, legacyImages] = await Promise.all([
    listMediaForProjects(env.DB, [id]),
    listProjectImagesByProjectIds(env.DB, [id]),
  ]);
  const assets = mediaAssets.get(id) ?? [];
  const objectKeys = [
    ...assets.map((asset) => asset.object_key),
    ...(legacyImages.get(id) ?? []).map((image) => image.object_key),
  ];
  const deleted = await permanentlyDeleteProject(env.DB, id, assets.map((asset) => asset.id), audit(githubUserId, 'project.permanently_deleted', id, {}));
  if (!deleted) throw HttpError.notFound('Project not found in trash.');
  const media = env.MEDIA;
  if (media) await Promise.all(objectKeys.map((objectKey) => media.delete(objectKey)));
}

export async function parseAdminProjectBody(request: Request): Promise<Record<string, unknown>> { return readBody(request); }
