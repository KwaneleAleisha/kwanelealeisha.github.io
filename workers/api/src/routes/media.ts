import { API_BASE_PATH } from '../config/constants';
import { enforceCsrfProtection } from '../middleware/csrf';
import { listMediaData, uploadMedia, associateMediaWithProject, removeMedia, getPublicMedia } from '../services/media.service';
import { resolveActiveAdminSession } from '../services/session.service';
import type { RequestContext } from '../types/api';
import type { RouteHandler, Router } from '../router';
import { HttpError } from '../utils/http-error';
import { jsonSuccess } from '../utils/response';

async function admin(context: RequestContext): Promise<string> { const s = await resolveActiveAdminSession(context.env, context.request.headers.get('Cookie')); if (!s) throw HttpError.unauthorized(); return s.github_user_id; }
async function write(context: RequestContext): Promise<string> { const s = await enforceCsrfProtection(context); if (!s) throw HttpError.unauthorized(); return s.github_user_id; }
function safe(handler: RouteHandler): RouteHandler { return async (c) => { try { return await handler(c); } catch (e) { if (e instanceof HttpError) throw e; throw HttpError.serviceUnavailable('Unable to process the media request.', e); } }; }

async function list(context: RequestContext): Promise<Response> { await admin(context); return jsonSuccess(await listMediaData(context.env, context.url.searchParams.get('search') ?? undefined, context.url.searchParams.get('type') ?? undefined), { requestId: context.requestId }); }
async function upload(context: RequestContext): Promise<Response> { await write(context); const form = await context.request.formData(); const files = form.getAll('file').filter((v): v is File => v instanceof File); if (files.length === 0) throw HttpError.badRequest('At least one file is required.'); const items = []; for (const file of files) items.push(await uploadMedia(context.env, file)); return jsonSuccess(items, { status: 201, requestId: context.requestId }); }
async function associate(context: RequestContext): Promise<Response> { await write(context); const body = await context.request.json<{ projectId?: string; altText?: string; displayOrder?: number; thumbnail?: boolean }>(); if (!body.projectId || typeof body.displayOrder !== 'number') throw HttpError.badRequest('projectId and displayOrder are required.'); return jsonSuccess(await associateMediaWithProject(context.env, context.params.id ?? '', body.projectId, body.altText ?? '', body.displayOrder, body.thumbnail === true), { requestId: context.requestId }); }
async function remove(context: RequestContext): Promise<Response> { await write(context); await removeMedia(context.env, context.params.id ?? ''); return jsonSuccess({ deleted: true }, { requestId: context.requestId }); }
async function deliver(context: RequestContext): Promise<Response> { if (!context.env.MEDIA) throw HttpError.serviceUnavailable('Media storage is not configured.'); const meta = await getPublicMedia(context.env, context.params.id ?? ''); const object = await context.env.MEDIA.get(meta.objectKey); if (!object) throw HttpError.notFound('Media not found.'); const headers = new Headers({ 'Content-Type': meta.mimeType, 'Cache-Control': 'public, max-age=31536000, immutable', ETag: object.httpEtag, 'Accept-Ranges': 'bytes' }); return new Response(object.body, { status: 200, headers }); }

export function registerMediaRoutes(router: Router): void { router.get(`${API_BASE_PATH}/admin/media`, safe(list)); router.post(`${API_BASE_PATH}/admin/media`, safe(upload)); router.patch(`${API_BASE_PATH}/admin/media/:id`, safe(associate)); router.delete(`${API_BASE_PATH}/admin/media/:id`, safe(remove)); router.get(`${API_BASE_PATH}/media/:id`, safe(deliver)); }
