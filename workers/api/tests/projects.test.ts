import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  findPublishedProjectBySlug,
  listPublishedProjects,
} from '../src/repositories/project.repository';
import {
  buildPublicMediaUrl,
  decodeProjectCursor,
  encodeProjectCursor,
  parseTechnologiesJson,
} from '../src/services/project.service';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  PublicProject,
  PublicProjectsListData,
} from '../src/types/api';
import { fetchWorker } from './helpers/worker';

interface SeedProjectInput {
  id: string;
  title: string;
  slug: string;
  summary?: string;
  description?: string;
  purpose?: string;
  significance?: string;
  category?: string;
  technologies?: readonly string[];
  githubUrl?: string | null;
  liveDemoUrl?: string | null;
  status?: 'draft' | 'published';
  featured?: boolean;
  displayOrder?: number;
  publishedAt?: string | null;
  deletedAt?: string | null;
  deletedBy?: string | null;
}

async function clearProjects(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM project_images'),
    env.DB.prepare('DELETE FROM project_videos'),
    env.DB.prepare('DELETE FROM projects'),
  ]);
}

async function seedProject(input: SeedProjectInput): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO projects (
      id, title, slug, summary, description, purpose, significance,
      category, technologies_json, github_url, live_demo_url,
      status, featured, display_order, published_at, deleted_at, deleted_by
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.id,
      input.title,
      input.slug,
      input.summary ?? `${input.title} summary`,
      input.description ?? `${input.title} description`,
      input.purpose ?? `${input.title} purpose`,
      input.significance ?? `${input.title} significance`,
      input.category ?? 'Web Development',
      JSON.stringify(input.technologies ?? ['TypeScript', 'React']),
      input.githubUrl ?? null,
      input.liveDemoUrl ?? null,
      input.status ?? 'published',
      input.featured ? 1 : 0,
      input.displayOrder ?? 0,
      input.publishedAt ??
        (input.status === 'draft' ? null : '2026-12-27T10:00:00.000Z'),
      input.deletedAt ?? null,
      input.deletedBy ?? null,
    )
    .run();
}

async function seedImage(input: {
  id: string;
  projectId: string;
  objectKey: string;
  altText?: string;
  displayOrder?: number;
  isThumbnail?: boolean;
}): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO project_images (
      id, project_id, object_key, alt_text, mime_type, size_bytes, display_order, is_thumbnail
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.id,
      input.projectId,
      input.objectKey,
      input.altText ?? '',
      'image/webp',
      4096,
      input.displayOrder ?? 0,
      input.isThumbnail ? 1 : 0,
    )
    .run();
}

async function seedVideo(input: {
  id: string;
  projectId: string;
  embedUrl: string;
  title?: string | null;
  displayOrder?: number;
}): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO project_videos (
      id, project_id, provider, embed_url, title, display_order
    ) VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      input.id,
      input.projectId,
      'google_drive',
      input.embedUrl,
      input.title ?? null,
      input.displayOrder ?? 0,
    )
    .run();
}

describe('Project repository and service helpers', () => {
  beforeEach(async () => {
    await clearProjects();
  });

  it('excludes draft and soft-deleted projects in repository queries', async () => {
    await seedProject({
      id: 'proj-pub',
      title: 'Published',
      slug: 'published-one',
      status: 'published',
    });
    await seedProject({
      id: 'proj-draft',
      title: 'Draft',
      slug: 'draft-one',
      status: 'draft',
    });
    await seedProject({
      id: 'proj-deleted',
      title: 'Deleted',
      slug: 'deleted-one',
      status: 'published',
      deletedAt: '2026-12-27T11:00:00.000Z',
      deletedBy: '123456',
    });

    const rows = await listPublishedProjects(env.DB, { limit: 10 });
    expect(rows.map((row) => row.id)).toEqual(['proj-pub']);

    expect(await findPublishedProjectBySlug(env.DB, 'published-one')).not.toBeNull();
    expect(await findPublishedProjectBySlug(env.DB, 'draft-one')).toBeNull();
    expect(await findPublishedProjectBySlug(env.DB, 'deleted-one')).toBeNull();
  });

  it('round-trips pagination cursors and rejects invalid cursors', () => {
    const encoded = encodeProjectCursor({
      featured: 1,
      displayOrder: 3,
      id: 'proj-abc',
    });
    expect(decodeProjectCursor(encoded)).toEqual({
      featured: 1,
      displayOrder: 3,
      id: 'proj-abc',
    });

    expect(() => decodeProjectCursor('not-valid-base64!!!')).toThrow();
    expect(() => decodeProjectCursor(btoa('[2,0,"x"]'))).toThrow();
    expect(() => decodeProjectCursor(btoa('[1,-1,"x"]'))).toThrow();
  });

  it('safely parses technologies JSON and builds encoded media URLs', () => {
    expect(parseTechnologiesJson('["React", 42, "TypeScript"]')).toEqual([
      'React',
      'TypeScript',
    ]);
    expect(parseTechnologiesJson('{broken')).toEqual([]);
    expect(buildPublicMediaUrl('projects/a b/thumb.webp')).toBe(
      '/api/v1/media/projects/a%20b/thumb.webp',
    );
  });
});

describe('Public project routes', () => {
  beforeEach(async () => {
    await clearProjects();
  });

  it('lists published non-deleted projects sorted featured-first, displayOrder, then id without internal fields', async () => {
    await seedProject({
      id: 'proj-b',
      title: 'Regular B',
      slug: 'regular-b',
      featured: false,
      displayOrder: 1,
    });
    await seedProject({
      id: 'proj-a',
      title: 'Regular A',
      slug: 'regular-a',
      featured: false,
      displayOrder: 1,
    });
    await seedProject({
      id: 'proj-feat-2',
      title: 'Featured Two',
      slug: 'featured-two',
      featured: true,
      displayOrder: 2,
    });
    await seedProject({
      id: 'proj-feat-1',
      title: 'Featured One',
      slug: 'featured-one',
      featured: true,
      displayOrder: 1,
    });
    await seedProject({
      id: 'proj-draft',
      title: 'Hidden Draft',
      slug: 'hidden-draft',
      status: 'draft',
    });
    await seedProject({
      id: 'proj-trashed',
      title: 'Trashed Project',
      slug: 'trashed-project',
      status: 'published',
      deletedAt: '2026-12-27T12:00:00.000Z',
      deletedBy: '99999',
    });

    await seedImage({
      id: 'img-gallery',
      projectId: 'proj-feat-1',
      objectKey: 'projects/feat-1/gallery.webp',
      altText: 'Gallery shot',
      displayOrder: 1,
      isThumbnail: false,
    });
    await seedImage({
      id: 'img-thumb',
      projectId: 'proj-feat-1',
      objectKey: 'projects/feat-1/thumb.webp',
      altText: 'Cover shot',
      displayOrder: 0,
      isThumbnail: true,
    });
    await seedVideo({
      id: 'vid-1',
      projectId: 'proj-feat-1',
      embedUrl: 'https://drive.google.com/file/d/demo/preview',
      title: 'Walkthrough',
      displayOrder: 0,
    });

    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/projects', {
        headers: { Origin: 'https://kwanelealeisha.github.io' },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      'https://kwanelealeisha.github.io',
    );

    const body = await response.json<ApiSuccessResponse<PublicProjectsListData>>();
    expect(body.success).toBe(true);
    expect(body.meta.requestId).toBe(response.headers.get('X-Request-Id'));
    expect(body.data.items.map((item) => item.id)).toEqual([
      'proj-feat-1',
      'proj-feat-2',
      'proj-a',
      'proj-b',
    ]);
    expect(body.data.pagination).toEqual({
      limit: 12,
      hasMore: false,
      nextCursor: null,
    });

    const first = body.data.items[0];
    expect(first).toBeDefined();
    expect(first?.thumbnail).toEqual({
      id: 'img-thumb',
      url: '/api/v1/media/projects/feat-1/thumb.webp',
      altText: 'Cover shot',
      displayOrder: 0,
      isThumbnail: true,
    });
    expect(first?.images.map((img) => img.id)).toEqual([
      'img-thumb',
      'img-gallery',
    ]);
    expect(first?.videos).toEqual([
      {
        id: 'vid-1',
        provider: 'google_drive',
        embedUrl: 'https://drive.google.com/file/d/demo/preview',
        title: 'Walkthrough',
        displayOrder: 0,
      },
    ]);

    const serialized = JSON.stringify(body.data);
    expect(serialized).not.toContain('deleted_at');
    expect(serialized).not.toContain('deleted_by');
    expect(serialized).not.toContain('deletedAt');
    expect(serialized).not.toContain('deletedBy');
    expect(serialized).not.toContain('object_key');
    expect(serialized).not.toContain('size_bytes');
    expect(serialized).not.toContain('mime_type');
    expect(serialized).not.toContain('"status"');
  });

  it('supports filtering by category, technology (case-insensitive), and featured flag', async () => {
    await seedProject({
      id: 'proj-1',
      title: 'Web Featured',
      slug: 'web-featured',
      category: 'Web Development',
      technologies: ['React', 'Cloudflare Workers'],
      featured: true,
    });
    await seedProject({
      id: 'proj-2',
      title: 'Web Regular',
      slug: 'web-regular',
      category: 'Web Development',
      technologies: ['Vue'],
      featured: false,
    });
    await seedProject({
      id: 'proj-3',
      title: 'Data Featured',
      slug: 'data-featured',
      category: 'Data Science',
      technologies: ['Python', 'Cloudflare Workers'],
      featured: true,
    });

    const filteredRes = await fetchWorker(
      'https://api.example.test/api/v1/projects?category=Web%20Development&technology=cloudflare%20workers&featured=true',
    );
    expect(filteredRes.status).toBe(200);
    const filteredBody =
      await filteredRes.json<ApiSuccessResponse<PublicProjectsListData>>();
    expect(filteredBody.data.items.map((item) => item.id)).toEqual(['proj-1']);

    const nonFeaturedRes = await fetchWorker(
      'https://api.example.test/api/v1/projects?featured=0',
    );
    expect(nonFeaturedRes.status).toBe(200);
    const nonFeaturedBody =
      await nonFeaturedRes.json<ApiSuccessResponse<PublicProjectsListData>>();
    expect(nonFeaturedBody.data.items.map((item) => item.id)).toEqual(['proj-2']);
  });

  it('paginates deterministically with limit and cursor', async () => {
    await seedProject({ id: 'p1', title: 'P1', slug: 'p1', featured: true, displayOrder: 0 });
    await seedProject({ id: 'p2', title: 'P2', slug: 'p2', featured: true, displayOrder: 1 });
    await seedProject({ id: 'p3', title: 'P3', slug: 'p3', featured: false, displayOrder: 0 });

    const page1Res = await fetchWorker(
      'https://api.example.test/api/v1/projects?limit=2',
    );
    expect(page1Res.status).toBe(200);
    const page1 = await page1Res.json<ApiSuccessResponse<PublicProjectsListData>>();
    expect(page1.data.items.map((item) => item.id)).toEqual(['p1', 'p2']);
    expect(page1.data.pagination.hasMore).toBe(true);
    expect(page1.data.pagination.nextCursor).toBeTruthy();

    const cursor = encodeURIComponent(page1.data.pagination.nextCursor ?? '');
    const page2Res = await fetchWorker(
      `https://api.example.test/api/v1/projects?limit=2&cursor=${cursor}`,
    );
    expect(page2Res.status).toBe(200);
    const page2 = await page2Res.json<ApiSuccessResponse<PublicProjectsListData>>();
    expect(page2.data.items.map((item) => item.id)).toEqual(['p3']);
    expect(page2.data.pagination.hasMore).toBe(false);
    expect(page2.data.pagination.nextCursor).toBeNull();
  });

  it('rejects invalid query parameters with 400 BAD_REQUEST', async () => {
    const badUrls = [
      'https://api.example.test/api/v1/projects?limit=0',
      'https://api.example.test/api/v1/projects?limit=51',
      'https://api.example.test/api/v1/projects?limit=abc',
      'https://api.example.test/api/v1/projects?featured=maybe',
      'https://api.example.test/api/v1/projects?cursor=invalid-cursor',
    ];

    for (const url of badUrls) {
      const response = await fetchWorker(url);
      expect(response.status).toBe(400);
      const body = await response.json<ApiErrorResponse>();
      expect(body.success).toBe(false);
      expect(body.error.code).toBe('BAD_REQUEST');
    }
  });

  it('returns published project detail by slug and 404 identically for missing, draft, soft-deleted, or invalid slugs', async () => {
    await seedProject({
      id: 'proj-detail',
      title: 'Detail Project',
      slug: 'detail-project',
      technologies: ['TypeScript', 'D1'],
      githubUrl: 'https://github.com/example/repo',
      liveDemoUrl: 'https://example.test/demo',
      featured: true,
    });
    await seedProject({
      id: 'proj-draft',
      title: 'Draft Project',
      slug: 'draft-project',
      status: 'draft',
    });
    await seedProject({
      id: 'proj-deleted',
      title: 'Deleted Project',
      slug: 'deleted-project',
      status: 'published',
      deletedAt: '2026-12-27T12:00:00.000Z',
      deletedBy: '123456',
    });

    const okRes = await fetchWorker(
      'https://api.example.test/api/v1/projects/detail-project',
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json<ApiSuccessResponse<PublicProject>>();
    expect(okBody.success).toBe(true);
    expect(okBody.data.slug).toBe('detail-project');
    expect(okBody.data.technologies).toEqual(['TypeScript', 'D1']);
    expect(okBody.data.githubUrl).toBe('https://github.com/example/repo');
    expect(okBody.data.liveDemoUrl).toBe('https://example.test/demo');
    expect(okBody.data.featured).toBe(true);

    const hiddenSlugs = [
      'non-existent',
      'draft-project',
      'deleted-project',
      'Invalid_Slug!',
    ];
    for (const slug of hiddenSlugs) {
      const response = await fetchWorker(
        `https://api.example.test/api/v1/projects/${encodeURIComponent(slug)}`,
      );
      expect(response.status).toBe(404);
      const body = await response.json<ApiErrorResponse>();
      expect(body.success).toBe(false);
      expect(body.error.code).toBe('NOT_FOUND');
      expect(body.error.message).toBe('Project not found.');
    }
  });

  it('returns safe 503 error when D1 fails during project listing or detail lookup', async () => {
    const failingDb = {
      prepare: () => ({
        bind: () => ({
          all: () => Promise.reject(new Error('INTERNAL_SQL_SECRET_ERROR')),
          first: () => Promise.reject(new Error('INTERNAL_SQL_SECRET_ERROR')),
        }),
      }),
    } as unknown as D1Database;

    const listRes = await fetchWorker(
      'https://api.example.test/api/v1/projects',
      { ...env, DB: failingDb },
    );
    expect(listRes.status).toBe(503);
    const listBody = await listRes.json<ApiErrorResponse>();
    expect(listBody.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(listBody)).not.toContain('INTERNAL_SQL_SECRET_ERROR');

    const detailRes = await fetchWorker(
      'https://api.example.test/api/v1/projects/some-project',
      { ...env, DB: failingDb },
    );
    expect(detailRes.status).toBe(503);
    const detailBody = await detailRes.json<ApiErrorResponse>();
    expect(detailBody.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(JSON.stringify(detailBody)).not.toContain('INTERNAL_SQL_SECRET_ERROR');
  });
});
