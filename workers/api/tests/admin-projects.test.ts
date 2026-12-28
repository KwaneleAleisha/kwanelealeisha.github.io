import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { SESSION_COOKIE_NAME } from '../src/config/constants';
import { insertAdminSession } from '../src/repositories/admin-session.repository';
import type { AdminProject, ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';
import type { Env } from '../src/types/env';
import { generateSecureToken, sha256Hex } from '../src/utils/crypto';
import { fetchWorker } from './helpers/worker';

const authEnv: Env = {
  ...env,
  GITHUB_CLIENT_ID: 'client-id',
  GITHUB_CLIENT_SECRET: 'client-secret',
  GITHUB_OAUTH_CALLBACK_URL: 'https://api.example.test/api/v1/auth/github/callback',
  SESSION_SECRET: 's'.repeat(64),
  ADMIN_GITHUB_USER_IDS: '202992844,110722193',
};

async function clearData(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM media_assets'),
    env.DB.prepare('DELETE FROM project_images'),
    env.DB.prepare('DELETE FROM project_videos'),
    env.DB.prepare('DELETE FROM project_video_links'),
    env.DB.prepare('DELETE FROM projects'),
    env.DB.prepare('DELETE FROM admin_sessions'),
    env.DB.prepare('DELETE FROM admin_audit_events'),
  ]);
}

async function session(options: {
  readonly githubUserId?: string;
  readonly expiresAt?: string;
  readonly revokedAt?: string | null;
} = {}): Promise<{ cookie: string; csrf: string }> {
  const token = generateSecureToken(32);
  const csrf = generateSecureToken(32);
  await insertAdminSession(env.DB, {
    id: await sha256Hex(token), github_user_id: options.githubUserId ?? '202992844', github_login: 'admin',
    csrf_token_hash: await sha256Hex(csrf), created_at: new Date().toISOString(),
    expires_at: options.expiresAt ?? new Date(Date.now() + 600_000).toISOString(), revoked_at: options.revokedAt ?? null,
  });
  return { cookie: `${SESSION_COOKIE_NAME}=${token}`, csrf };
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const current = await session();
  return requestWithSession(current, path, init);
}

async function requestWithSession(current: { readonly cookie: string; readonly csrf: string }, path: string, init: RequestInit = {}, origin = 'https://kwanelealeisha.github.io', csrf = current.csrf): Promise<Response> {
  const headers = new Headers(init.headers);
  if (origin.length > 0) headers.set('Origin', origin);
  headers.set('Cookie', current.cookie);
  if (init.method !== undefined && init.method !== 'GET') {
    if (csrf.length > 0) headers.set('X-CSRF-Token', csrf);
    headers.set('Content-Type', 'application/json');
  }
  return fetchWorker(new Request(`https://api.example.test${path}`, { ...init, headers }), authEnv);
}

const payload = {
  title: 'Secure Portfolio Project', summary: 'A summary', description: 'A description',
  purpose: 'A purpose', significance: 'A significance', category: 'Web',
  technologies: ['TypeScript', 'Cloudflare'], githubUrl: 'https://github.com/example/project',
  liveDemoUrl: 'https://example.test/project', featured: true, displayOrder: 2,
};

beforeEach(clearData);

describe('admin project management', () => {
  it('requires an authenticated session for admin reads and CSRF for writes', async () => {
    const response = await fetchWorker('https://api.example.test/api/v1/admin/projects', authEnv);
    expect(response.status).toBe(401);
    const write = await fetchWorker(new Request('https://api.example.test/api/v1/admin/projects', { method: 'POST', body: '{}' }), authEnv);
    expect(write.status).toBe(403);
  });

  it('creates a draft, returns media-capable admin data, and records an audit event', async () => {
    const response = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    expect(response.status).toBe(201);
    const body = await response.json<ApiSuccessResponse<AdminProject>>();
    expect(body.data.status).toBe('draft');
    expect(body.data.slug).toBe('secure-portfolio-project');
    expect(body.data.technologies).toEqual(payload.technologies);
    const audit = await env.DB.prepare('SELECT action, github_user_id FROM admin_audit_events').first<{ action: string; github_user_id: string }>();
    expect(audit).toEqual({ action: 'project.created', github_user_id: '202992844' });
  });

  it('stores validated YouTube and Vimeo links with safe provider embeds', async () => {
    const response = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify({ ...payload, videoLinks: [
      { url: 'https://youtu.be/abc_123', title: 'Walkthrough' },
      { url: 'https://vimeo.com/123456789', title: 'Case study' },
    ] }) });
    expect(response.status).toBe(201);
    const project = (await response.json<ApiSuccessResponse<AdminProject>>()).data;
    expect(project.videos.map((video) => ({ provider: video.provider, url: video.url, embedUrl: video.embedUrl }))).toEqual([
      { provider: 'youtube', url: 'https://youtu.be/abc_123', embedUrl: 'https://www.youtube-nocookie.com/embed/abc_123' },
      { provider: 'vimeo', url: 'https://vimeo.com/123456789', embedUrl: 'https://player.vimeo.com/video/123456789' },
    ]);
    const invalid = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify({ ...payload, title: 'Invalid video project', videoLinks: [{ url: 'https://example.com/video' }] }) });
    expect(invalid.status).toBe(400);
  });

  it('supports authenticated listing, detail, search and status filtering', async () => {
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const createdBody = await created.json<ApiSuccessResponse<AdminProject>>();
    const second = await request('/api/v1/admin/projects', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        title: 'Data Platform Project',
        category: 'Data',
        technologies: ['Python'],
        featured: false,
        status: 'published',
      }),
    });
    expect(second.status).toBe(201);
    const list = await request('/api/v1/admin/projects?status=draft&search=Secure');
    expect(list.status).toBe(200);
    const listBody = await list.json<ApiSuccessResponse<{ items: readonly AdminProject[] }>>();
    expect(listBody.data.items).toHaveLength(1);
    const detail = await request(`/api/v1/admin/projects/${createdBody.data.id}`);
    expect((await detail.json<ApiSuccessResponse<AdminProject>>()).data.id).toBe(createdBody.data.id);

    const category = await request('/api/v1/admin/projects?category=Data&featured=false');
    const categoryItems = (await category.json<ApiSuccessResponse<{ items: readonly AdminProject[] }>>()).data.items;
    expect(categoryItems.map((item) => item.title)).toEqual(['Data Platform Project']);
    const sorted = await request('/api/v1/admin/projects?sort=title&order=asc&limit=1');
    const sortedBody = await sorted.json<ApiSuccessResponse<{ items: readonly AdminProject[]; pagination: { hasMore: boolean } }>>();
    expect(sortedBody.data.items[0]?.title).toBe('Data Platform Project');
    expect(sortedBody.data.pagination.hasMore).toBe(true);
  });

  it('returns exact authenticated project statistics without page-size approximation', async () => {
    const draft = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const draftProject = (await draft.json<ApiSuccessResponse<AdminProject>>()).data;
    const published = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify({ ...payload, title: 'Published Stats Project', status: 'published', featured: false }) });
    const publishedProject = (await published.json<ApiSuccessResponse<AdminProject>>()).data;
    await request(`/api/v1/admin/projects/${draftProject.id}`, { method: 'DELETE' });
    const stats = await request('/api/v1/admin/projects/stats');
    expect(stats.status).toBe(200);
    expect((await stats.json<ApiSuccessResponse<{ totalActiveProjects: number; publishedProjects: number; draftProjects: number; featuredProjects: number; deletedProjects: number }>>()).data).toEqual({
      totalActiveProjects: 1,
      publishedProjects: 1,
      draftProjects: 0,
      featuredProjects: 0,
      deletedProjects: 1,
    });
    const unauthenticated = await fetchWorker('https://api.example.test/api/v1/admin/projects/stats', authEnv);
    expect(unauthenticated.status).toBe(401);
    expect(publishedProject.status).toBe('published');
  });

  it('updates partially, publishes, unpublishes, and soft-deletes without deleting media', async () => {
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const project = (await created.json<ApiSuccessResponse<AdminProject>>()).data;
    const updated = await request(`/api/v1/admin/projects/${project.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Renamed Project' }) });
    expect((await updated.json<ApiSuccessResponse<AdminProject>>()).data.slug).toBe('renamed-project');
    const published = await request(`/api/v1/admin/projects/${project.id}/publish`, { method: 'POST', body: '{}' });
    expect((await published.json<ApiSuccessResponse<AdminProject>>()).data.status).toBe('published');
    const unpublished = await request(`/api/v1/admin/projects/${project.id}/unpublish`, { method: 'POST', body: '{}' });
    expect((await unpublished.json<ApiSuccessResponse<AdminProject>>()).data.status).toBe('draft');
    const deleted = await request(`/api/v1/admin/projects/${project.id}`, { method: 'DELETE' });
    expect(deleted.status).toBe(200);
    expect((await env.DB.prepare('SELECT deleted_at, deleted_by FROM projects WHERE id = ?').bind(project.id).first<{ deleted_at: string | null; deleted_by: string | null }>())).toMatchObject({ deleted_by: '202992844' });
    const publicResponse = await fetchWorker(`https://api.example.test/api/v1/projects/${project.slug}`);
    expect(publicResponse.status).toBe(404);
  });

  it('rejects duplicate slugs, invalid input, and attempts to modify deleted projects', async () => {
    const first = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const firstProject = (await first.json<ApiSuccessResponse<AdminProject>>()).data;
    const duplicate = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    expect(duplicate.status).toBe(409);
    const invalid = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify({ ...payload, technologies: [] }) });
    expect(invalid.status).toBe(400);
    await request(`/api/v1/admin/projects/${firstProject.id}`, { method: 'DELETE' });
    const update = await request(`/api/v1/admin/projects/${firstProject.id}`, { method: 'PATCH', body: JSON.stringify({ title: 'Nope' }) });
    expect(update.status).toBe(404);
    const error = await update.json<ApiErrorResponse>();
    expect(JSON.stringify(error)).not.toContain('SQL');
  });

  it('rejects missing, invalid, expired, revoked, and no-longer-allowlisted sessions', async () => {
    const noCookie = await fetchWorker(new Request('https://api.example.test/api/v1/admin/projects', { headers: { Origin: 'https://kwanelealeisha.github.io' } }), authEnv);
    expect(noCookie.status).toBe(401);
    const invalidCookie = await fetchWorker(new Request('https://api.example.test/api/v1/admin/projects', { headers: { Origin: 'https://kwanelealeisha.github.io', Cookie: `${SESSION_COOKIE_NAME}=invalid` } }), authEnv);
    expect(invalidCookie.status).toBe(401);
    const expired = await session({ expiresAt: '2020-01-01T00:00:00.000Z' });
    expect((await requestWithSession(expired, '/api/v1/admin/projects')).status).toBe(401);
    const revoked = await session({ revokedAt: new Date().toISOString() });
    expect((await requestWithSession(revoked, '/api/v1/admin/projects')).status).toBe(401);
    const removedFromAllowlist = await session({ githubUserId: '999999999' });
    expect((await requestWithSession(removedFromAllowlist, '/api/v1/admin/projects')).status).toBe(401);
  });

  it('requires exact origin and a session-bound CSRF token for mutations', async () => {
    const current = await session();
    const missingToken = await requestWithSession(current, '/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) }, 'https://kwanelealeisha.github.io', '');
    expect(missingToken.status).toBe(403);
    const wrongToken = await requestWithSession(current, '/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) }, 'https://kwanelealeisha.github.io', generateSecureToken(32));
    expect(wrongToken.status).toBe(403);
    const otherSession = await session();
    const otherToken = await requestWithSession(current, '/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) }, 'https://kwanelealeisha.github.io', otherSession.csrf);
    expect(otherToken.status).toBe(403);
    const missingOrigin = await requestWithSession(current, '/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) }, '', current.csrf);
    expect(missingOrigin.status).toBe(403);
    const disallowedOrigin = await requestWithSession(current, '/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) }, 'https://evil.example', current.csrf);
    expect(disallowedOrigin.status).toBe(403);
  });

  it('lists deleted projects only when requested, exposes deleted detail only to admins, and restores atomically', async () => {
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify({ ...payload, status: 'published' }) });
    const project = (await created.json<ApiSuccessResponse<AdminProject>>()).data;
    const activeResponse = await request('/api/v1/admin/projects', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        title: 'Active Recovery Project',
        category: 'Active',
        featured: false,
      }),
    });
    const activeProject = (await activeResponse.json<ApiSuccessResponse<AdminProject>>()).data;
    await env.DB.prepare(`INSERT INTO project_images (id, project_id, object_key, mime_type, size_bytes, is_thumbnail) VALUES (?, ?, ?, ?, ?, ?)`)
      .bind('restore-image', project.id, 'projects/restore/image.webp', 'image/webp', 1024, 1).run();
    await env.DB.prepare(`INSERT INTO project_videos (id, project_id, provider, embed_url) VALUES (?, ?, ?, ?)`)
      .bind('restore-video', project.id, 'google_drive', 'https://drive.google.com/file/d/restore/preview').run();
    await request(`/api/v1/admin/projects/${project.id}`, { method: 'DELETE' });

    expect((await fetchWorker('https://api.example.test/api/v1/projects')).status).toBe(200);
    expect((await fetchWorker(`https://api.example.test/api/v1/projects/${project.slug}`)).status).toBe(404);
    const normalList = await request('/api/v1/admin/projects');
    const normalItems = (await normalList.json<ApiSuccessResponse<{ items: readonly AdminProject[] }>>()).data.items;
    expect(normalItems.map((item) => item.id)).toEqual([activeProject.id]);
    const explicitActiveList = await request('/api/v1/admin/projects?deleted=false');
    const explicitActiveItems = (await explicitActiveList.json<ApiSuccessResponse<{ items: readonly AdminProject[] }>>()).data.items;
    expect(explicitActiveItems.map((item) => item.id)).toEqual([activeProject.id]);
    const deletedList = await request('/api/v1/admin/projects?deleted=true');
    const deletedItems = (await deletedList.json<ApiSuccessResponse<{ items: readonly AdminProject[] }>>()).data.items;
    expect(deletedItems.map((item) => item.id)).toEqual([project.id]);
    expect(deletedItems[0]).toMatchObject({ deletedBy: '202992844' });
    const deletedDetail = await request(`/api/v1/admin/projects/${project.id}`);
    const deletedProject = (await deletedDetail.json<ApiSuccessResponse<AdminProject>>()).data;
    expect(deletedProject.deletedAt).toBeTruthy();
    expect(deletedProject.images.map((image) => image.id)).toEqual(['restore-image']);
    expect(deletedProject.videos.map((video) => video.id)).toEqual(['restore-video']);

    const restored = await request(`/api/v1/admin/projects/${project.id}/restore`, { method: 'POST', body: '{}' });
    expect(restored.status).toBe(200);
    const restoredProject = (await restored.json<ApiSuccessResponse<AdminProject>>()).data;
    expect(restoredProject).toMatchObject({ deletedAt: null, deletedBy: null, status: 'published' });
    expect(restoredProject.images).toHaveLength(1);
    expect((await fetchWorker(`https://api.example.test/api/v1/projects/${project.slug}`)).status).toBe(200);
    const audit = await env.DB.prepare(`SELECT action FROM admin_audit_events WHERE resource_id = ? ORDER BY created_at ASC`).bind(project.id).all<{ action: string }>();
    expect(audit.results.map((event) => event.action)).toContain('project.deleted');
    expect(audit.results.map((event) => event.action)).toContain('project.restored');
  });

  it('keeps restored drafts private and validates deleted query values', async () => {
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const project = (await created.json<ApiSuccessResponse<AdminProject>>()).data;
    await request(`/api/v1/admin/projects/${project.id}`, { method: 'DELETE' });
    await request(`/api/v1/admin/projects/${project.id}/restore`, { method: 'POST', body: '{}' });
    expect((await fetchWorker(`https://api.example.test/api/v1/projects/${project.slug}`)).status).toBe(404);
    const invalid = await request('/api/v1/admin/projects?deleted=yes');
    expect(invalid.status).toBe(400);
    const activeRestore = await request(`/api/v1/admin/projects/${project.id}/restore`, { method: 'POST', body: '{}' });
    expect(activeRestore.status).toBe(409);
  });

  it('permanently deletes a trashed project and its owned media without touching unrelated media', async () => {
    const media = env.MEDIA;
    if (!media) throw new Error('Media test binding is unavailable.');
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const project = (await created.json<ApiSuccessResponse<AdminProject>>()).data;
    const unrelatedMediaId = 'unrelated-media';
    const ownedMediaId = 'owned-media';
    await media.put('media/unrelated.webp', new Uint8Array([1, 2, 3]), { httpMetadata: { contentType: 'image/webp' } });
    await media.put('media/owned.webp', new Uint8Array([4, 5, 6]), { httpMetadata: { contentType: 'image/webp' } });
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO media_assets (id, object_key, original_filename, mime_type, media_type, size_bytes, project_id, alt_text, display_order, is_thumbnail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(unrelatedMediaId, 'media/unrelated.webp', 'unrelated.webp', 'image/webp', 'image', 3, null, '', 0, 0, new Date().toISOString()),
      env.DB.prepare(`INSERT INTO media_assets (id, object_key, original_filename, mime_type, media_type, size_bytes, project_id, alt_text, display_order, is_thumbnail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .bind(ownedMediaId, 'media/owned.webp', 'owned.webp', 'image/webp', 'image', 3, project.id, '', 0, 1, new Date().toISOString()),
    ]);
    await request(`/api/v1/admin/projects/${project.id}`, { method: 'DELETE' });
    const permanent = await request(`/api/v1/admin/projects/${project.id}/permanent`, { method: 'DELETE' });
    expect(permanent.status).toBe(200);
    expect(await env.DB.prepare('SELECT id FROM projects WHERE id = ?').bind(project.id).first()).toBeNull();
    expect(await env.DB.prepare('SELECT id FROM media_assets WHERE id = ?').bind(ownedMediaId).first()).toBeNull();
    expect(await env.DB.prepare('SELECT id FROM media_assets WHERE id = ?').bind(unrelatedMediaId).first()).not.toBeNull();
    expect(await media.get('media/owned.webp')).toBeNull();
    expect(await media.get('media/unrelated.webp')).not.toBeNull();
    const audit = await env.DB.prepare('SELECT action FROM admin_audit_events WHERE resource_id = ? ORDER BY created_at ASC').bind(project.id).all<{ action: string }>();
    expect(audit.results.map((event) => event.action)).toContain('project.permanently_deleted');
  });

  it('archives and unarchives projects using the deployed schema columns', async () => {
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const project = (await created.json<ApiSuccessResponse<AdminProject>>()).data;
    const archived = await request(`/api/v1/admin/projects/${project.id}/archive`, { method: 'POST', body: '{}' });
    expect(archived.status).toBe(200);
    expect((await archived.json<ApiSuccessResponse<AdminProject>>()).data.status).toBe('archived');
    expect((await fetchWorker(`https://api.example.test/api/v1/projects/${project.slug}`)).status).toBe(404);
    const unarchived = await request(`/api/v1/admin/projects/${project.id}/unarchive`, { method: 'POST', body: '{}' });
    expect((await unarchived.json<ApiSuccessResponse<AdminProject>>()).data.status).toBe('draft');
    const row = await env.DB.prepare('SELECT status, archived_at, archived_by FROM projects WHERE id = ?').bind(project.id).first<{ status: string; archived_at: string | null; archived_by: string | null }>();
    expect(row).toMatchObject({ status: 'draft', archived_at: null, archived_by: null });
  });
});
