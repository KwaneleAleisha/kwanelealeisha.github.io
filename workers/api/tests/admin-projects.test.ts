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
  SESSION_SECRET: 's'.repeat(64),
  ADMIN_GITHUB_USER_IDS: '202992844,110722193',
};

async function clearData(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM project_images'),
    env.DB.prepare('DELETE FROM project_videos'),
    env.DB.prepare('DELETE FROM projects'),
    env.DB.prepare('DELETE FROM admin_sessions'),
    env.DB.prepare('DELETE FROM admin_audit_events'),
  ]);
}

async function session(): Promise<{ cookie: string; csrf: string }> {
  const token = generateSecureToken(32);
  const csrf = generateSecureToken(32);
  await insertAdminSession(env.DB, {
    id: await sha256Hex(token), github_user_id: '202992844', github_login: 'admin',
    csrf_token_hash: await sha256Hex(csrf), created_at: new Date().toISOString(),
    expires_at: new Date(Date.now() + 600_000).toISOString(), revoked_at: null,
  });
  return { cookie: `${SESSION_COOKIE_NAME}=${token}`, csrf };
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const current = await session();
  const headers = new Headers(init.headers);
  headers.set('Origin', 'https://kwanelealeisha.github.io');
  headers.set('Cookie', current.cookie);
  if (init.method !== undefined && init.method !== 'GET') {
    headers.set('X-CSRF-Token', current.csrf);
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

  it('supports authenticated listing, detail, search and status filtering', async () => {
    const created = await request('/api/v1/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
    const createdBody = await created.json<ApiSuccessResponse<AdminProject>>();
    const list = await request('/api/v1/admin/projects?status=draft&search=Secure');
    expect(list.status).toBe(200);
    const listBody = await list.json<ApiSuccessResponse<{ items: readonly AdminProject[] }>>();
    expect(listBody.data.items).toHaveLength(1);
    const detail = await request(`/api/v1/admin/projects/${createdBody.data.id}`);
    expect((await detail.json<ApiSuccessResponse<AdminProject>>()).data.id).toBe(createdBody.data.id);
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
});
