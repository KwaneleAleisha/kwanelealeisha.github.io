import {
  API_BASE_PATH,
  DEFAULT_PROJECTS_PAGE_LIMIT,
  MAX_PROJECTS_PAGE_LIMIT,
} from '../config/constants';
import {
  findPublishedProjectBySlug,
  listProjectImagesByProjectIds,
  listProjectVideosByProjectIds,
  listProjectVideoLinksByProjectIds,
  listPublishedProjects,
  type ListPublishedProjectsParams,
  type ProjectCursor,
} from '../repositories/project.repository';
import type {
  ApiErrorDetail,
  PublicProject,
  PublicProjectImage,
  PublicProjectVideo,
  PublicProjectsListData,
} from '../types/api';
import type {
  ProjectImageRow,
  MediaAssetRow,
  ProjectRow,
  ProjectVideoRow,
  ProjectVideoLinkRow,
} from '../types/database';
import type { Env } from '../types/env';
import { HttpError } from '../utils/http-error';
import { listMediaForProjects } from './media.service';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 120;
const MAX_FILTER_LENGTH = 100;
const MAX_CURSOR_LENGTH = 256;

function encodeBase64Url(value: string): string {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function decodeBase64Url(value: string): string {
  const padded = value
    .replaceAll('-', '+')
    .replaceAll('_', '/')
    .padEnd(Math.ceil(value.length / 4) * 4, '=');
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new TextDecoder().decode(bytes);
}

export function isValidSlug(slug: string): boolean {
  return slug.length > 0 && slug.length <= MAX_SLUG_LENGTH && SLUG_PATTERN.test(slug);
}

export function encodeProjectCursor(cursor: ProjectCursor): string {
  return encodeBase64Url(
    JSON.stringify([cursor.featured, cursor.displayOrder, cursor.id]),
  );
}

export function decodeProjectCursor(rawCursor: string): ProjectCursor {
  if (rawCursor.length === 0 || rawCursor.length > MAX_CURSOR_LENGTH) {
    throw HttpError.badRequest('Invalid pagination cursor.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decodeBase64Url(rawCursor));
  } catch {
    throw HttpError.badRequest('Invalid pagination cursor.');
  }

  if (!Array.isArray(parsed) || parsed.length !== 3) {
    throw HttpError.badRequest('Invalid pagination cursor.');
  }

  const [featured, displayOrder, id] = parsed as unknown[];
  if (
    (featured !== 0 && featured !== 1) ||
    typeof displayOrder !== 'number' ||
    !Number.isInteger(displayOrder) ||
    displayOrder < 0 ||
    typeof id !== 'string' ||
    id.trim().length === 0
  ) {
    throw HttpError.badRequest('Invalid pagination cursor.');
  }

  return {
    featured,
    displayOrder,
    id,
  };
}

function parseOptionalTextFilter(
  searchParams: URLSearchParams,
  name: string,
  details: ApiErrorDetail[],
): string | undefined {
  const raw = searchParams.get(name);
  if (raw === null) {
    return undefined;
  }

  const trimmed = raw.trim();
  if (trimmed.length === 0) {
    return undefined;
  }

  if (trimmed.length > MAX_FILTER_LENGTH) {
    details.push({
      field: name,
      message: `Must be at most ${String(MAX_FILTER_LENGTH)} characters.`,
    });
    return undefined;
  }

  return trimmed;
}

function parseFeaturedFilter(
  searchParams: URLSearchParams,
  details: ApiErrorDetail[],
): boolean | undefined {
  const raw = searchParams.get('featured');
  if (raw === null) {
    return undefined;
  }

  const normalized = raw.trim().toLowerCase();
  if (normalized === 'true' || normalized === '1') {
    return true;
  }
  if (normalized === 'false' || normalized === '0') {
    return false;
  }

  details.push({
    field: 'featured',
    message: 'Must be one of: true, false, 1, 0.',
  });
  return undefined;
}

function parseLimitParam(
  searchParams: URLSearchParams,
  details: ApiErrorDetail[],
): number {
  const raw = searchParams.get('limit');
  if (raw === null || raw.trim().length === 0) {
    return DEFAULT_PROJECTS_PAGE_LIMIT;
  }

  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    details.push({
      field: 'limit',
      message: `Must be an integer between 1 and ${String(MAX_PROJECTS_PAGE_LIMIT)}.`,
    });
    return DEFAULT_PROJECTS_PAGE_LIMIT;
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (parsed < 1 || parsed > MAX_PROJECTS_PAGE_LIMIT) {
    details.push({
      field: 'limit',
      message: `Must be an integer between 1 and ${String(MAX_PROJECTS_PAGE_LIMIT)}.`,
    });
    return DEFAULT_PROJECTS_PAGE_LIMIT;
  }

  return parsed;
}

export function parsePublicProjectsQuery(
  searchParams: URLSearchParams,
): ListPublishedProjectsParams {
  const details: ApiErrorDetail[] = [];

  const category = parseOptionalTextFilter(searchParams, 'category', details);
  const technology = parseOptionalTextFilter(searchParams, 'technology', details);
  const featured = parseFeaturedFilter(searchParams, details);
  const limit = parseLimitParam(searchParams, details);

  const rawCursor = searchParams.get('cursor');
  let cursor: ProjectCursor | undefined;
  if (rawCursor !== null && rawCursor.trim().length > 0) {
    try {
      cursor = decodeProjectCursor(rawCursor.trim());
    } catch {
      details.push({
        field: 'cursor',
        message: 'Invalid pagination cursor.',
      });
    }
  }

  if (details.length > 0) {
    throw HttpError.badRequest('Invalid query parameters.', details);
  }

  return {
    limit,
    ...(category !== undefined ? { category } : {}),
    ...(technology !== undefined ? { technology } : {}),
    ...(featured !== undefined ? { featured } : {}),
    ...(cursor !== undefined ? { cursor } : {}),
  };
}

export function parseTechnologiesJson(raw: string): readonly string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed.filter((item): item is string => typeof item === 'string');
}

export function buildPublicMediaUrl(objectKey: string): string {
  const encodedPath = objectKey
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `${API_BASE_PATH}/media/${encodedPath}`;
}

function mapProjectImageRow(row: ProjectImageRow): PublicProjectImage {
  return {
    id: row.id,
    url: buildPublicMediaUrl(row.object_key),
    altText: row.alt_text,
    displayOrder: row.display_order,
    isThumbnail: row.is_thumbnail === 1,
  };
}

function mapProjectVideoRow(row: ProjectVideoRow): PublicProjectVideo {
  return {
    id: row.id,
    provider: row.provider,
    embedUrl: row.embed_url,
    title: row.title,
    displayOrder: row.display_order,
  };
}

function mapProjectVideoLinkRow(row: ProjectVideoLinkRow): PublicProjectVideo {
  return {
    id: row.id,
    provider: row.provider,
    embedUrl: row.embed_url,
    title: row.title,
    displayOrder: row.display_order,
  };
}

function mapMediaVideo(asset: MediaAssetRow): PublicProjectVideo {
  return {
    id: asset.id,
    provider: 'r2',
    embedUrl: buildPublicMediaUrl(asset.id),
    title: asset.original_filename,
    displayOrder: asset.display_order,
  };
}

export function mapProjectRowToPublic(
  row: ProjectRow,
  imageRows: readonly ProjectImageRow[],
  videoRows: readonly ProjectVideoRow[],
  mediaVideos: readonly MediaAssetRow[] = [],
  videoLinks: readonly ProjectVideoLinkRow[] = [],
): PublicProject {
  const images = imageRows.map(mapProjectImageRow);
  const videos = [...videoRows.map(mapProjectVideoRow), ...mediaVideos.map(mapMediaVideo), ...videoLinks.map(mapProjectVideoLinkRow)].sort((left, right) => left.displayOrder - right.displayOrder);
  const thumbnail = images.find((image) => image.isThumbnail) ?? null;

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    summary: row.summary,
    description: row.description,
    purpose: row.purpose,
    significance: row.significance,
    category: row.category,
    technologies: parseTechnologiesJson(row.technologies_json),
    githubUrl: row.github_url,
    liveDemoUrl: row.live_demo_url,
    featured: row.featured === 1,
    displayOrder: row.display_order,
    thumbnail,
    images,
    videos,
    publishedAt: row.published_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function getPublishedProjects(
  env: Env,
  searchParams: URLSearchParams,
): Promise<PublicProjectsListData> {
  const params = parsePublicProjectsQuery(searchParams);

  let rows: readonly ProjectRow[];
  let imagesByProject: Map<string, ProjectImageRow[]>;
  let videosByProject: Map<string, ProjectVideoRow[]>;
  let videoLinksByProject: Map<string, ProjectVideoLinkRow[]>;

  try {
    rows = await listPublishedProjects(env.DB, params);
    const hasMore = rows.length > params.limit;
    const pageRows = hasMore ? rows.slice(0, params.limit) : rows;
    const projectIds = pageRows.map((row) => row.id);

    [imagesByProject, videosByProject, videoLinksByProject] = await Promise.all([
      listProjectImagesByProjectIds(env.DB, projectIds),
      listProjectVideosByProjectIds(env.DB, projectIds),
      listProjectVideoLinksByProjectIds(env.DB, projectIds),
    ]);
    const mediaByProject = await listMediaForProjects(env.DB, projectIds);

    const items = pageRows.map((row) =>
      mapProjectRowToPublic(
        row,
        [...(imagesByProject.get(row.id) ?? []), ...(mediaByProject.get(row.id) ?? []).filter((asset) => asset.media_type === 'image').map((asset) => ({ id: asset.id, project_id: row.id, object_key: asset.id, alt_text: asset.alt_text, mime_type: asset.mime_type, size_bytes: asset.size_bytes, display_order: asset.display_order, is_thumbnail: asset.is_thumbnail, created_at: asset.created_at }))],
        videosByProject.get(row.id) ?? [],
        (mediaByProject.get(row.id) ?? []).filter((asset) => asset.media_type === 'video'),
        videoLinksByProject.get(row.id) ?? [],
      ),
    );

    const lastRow = hasMore ? pageRows[pageRows.length - 1] : undefined;
    const nextCursor =
      lastRow !== undefined
        ? encodeProjectCursor({
            featured: lastRow.featured,
            displayOrder: lastRow.display_order,
            id: lastRow.id,
          })
        : null;

    return {
      items,
      pagination: {
        limit: params.limit,
        hasMore,
        nextCursor,
      },
    };
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw HttpError.serviceUnavailable('Unable to load projects.', error);
  }
}

export async function getPublishedProjectBySlug(
  env: Env,
  slug: string,
): Promise<PublicProject> {
  const normalizedSlug = slug.trim();
  if (!isValidSlug(normalizedSlug)) {
    throw HttpError.notFound('Project not found.');
  }

  let row: ProjectRow | null;
  let imagesByProject: Map<string, ProjectImageRow[]>;
  let videosByProject: Map<string, ProjectVideoRow[]>;
  let videoLinksByProject: Map<string, ProjectVideoLinkRow[]>;
  let mediaByProject: Map<string, MediaAssetRow[]>;

  try {
    row = await findPublishedProjectBySlug(env.DB, normalizedSlug);
    if (row === null) {
      throw HttpError.notFound('Project not found.');
    }

    [imagesByProject, videosByProject, videoLinksByProject] = await Promise.all([
      listProjectImagesByProjectIds(env.DB, [row.id]),
      listProjectVideosByProjectIds(env.DB, [row.id]),
      listProjectVideoLinksByProjectIds(env.DB, [row.id]),
    ]);
    mediaByProject = await listMediaForProjects(env.DB, [row.id]);
  } catch (error) {
    if (error instanceof HttpError) {
      throw error;
    }
    throw HttpError.serviceUnavailable('Unable to load project.', error);
  }

  return mapProjectRowToPublic(
    row,
    [...(imagesByProject.get(row.id) ?? []), ...(mediaByProject.get(row.id) ?? []).filter((asset) => asset.media_type === 'image').map((asset) => ({ id: asset.id, project_id: row.id, object_key: asset.id, alt_text: asset.alt_text, mime_type: asset.mime_type, size_bytes: asset.size_bytes, display_order: asset.display_order, is_thumbnail: asset.is_thumbnail, created_at: asset.created_at }))],
    videosByProject.get(row.id) ?? [],
    (mediaByProject.get(row.id) ?? []).filter((asset) => asset.media_type === 'video'),
    videoLinksByProject.get(row.id) ?? [],
  );
}
