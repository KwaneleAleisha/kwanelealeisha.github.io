import { API_BASE_PATH } from '../config/constants';
import { enforceCsrfProtection } from '../middleware/csrf';
import { resolveActiveAdminSession } from '../services/session.service';
import {
  changeProjectPublication,
  createAdminProject,
  deleteAdminProject,
  getAdminProject,
  getAdminProjectStatsData,
  listAdminProjectData,
  parseAdminProjectBody,
  restoreAdminProject,
  permanentlyDeleteAdminProject,
  updateAdminProject,
  archiveAdminProject,
  restoreArchivedProject,
} from '../services/admin-project.service';
import type { RouteHandler, Router } from '../router';
import type { RequestContext } from '../types/api';
import { HttpError } from '../utils/http-error';
import { jsonSuccess } from '../utils/response';

async function requireReadSession(context: RequestContext): Promise<string> {
  const session = await resolveActiveAdminSession(context.env, context.request.headers.get('Cookie'));
  if (session === null) throw HttpError.unauthorized();
  return session.github_user_id;
}

async function requireWriteSession(context: RequestContext): Promise<string> {
  const session = await enforceCsrfProtection(context);
  if (session === null) throw HttpError.unauthorized();
  return session.github_user_id;
}

async function handleList(context: RequestContext): Promise<Response> {
  await requireReadSession(context);
  return jsonSuccess(await listAdminProjectData(context.env, context.url.searchParams), { requestId: context.requestId });
}

async function handleStats(context: RequestContext): Promise<Response> {
  await requireReadSession(context);
  return jsonSuccess(await getAdminProjectStatsData(context.env), { requestId: context.requestId });
}

async function handleDetail(context: RequestContext): Promise<Response> {
  await requireReadSession(context);
  const id = context.params.id;
  if (id === undefined || id.length === 0) throw HttpError.notFound('Project not found.');
  return jsonSuccess(await getAdminProject(context.env, id), { requestId: context.requestId });
}

async function handleCreate(context: RequestContext): Promise<Response> {
  const githubUserId = await requireWriteSession(context);
  return jsonSuccess(await createAdminProject(context.env, githubUserId, await parseAdminProjectBody(context.request)), { status: 201, requestId: context.requestId });
}

async function handleUpdate(context: RequestContext): Promise<Response> {
  const githubUserId = await requireWriteSession(context);
  const id = context.params.id;
  if (id === undefined || id.length === 0) throw HttpError.notFound('Project not found.');
  return jsonSuccess(await updateAdminProject(context.env, githubUserId, id, await parseAdminProjectBody(context.request)), { requestId: context.requestId });
}

async function handlePublish(context: RequestContext, publish: boolean): Promise<Response> {
  const githubUserId = await requireWriteSession(context);
  const id = context.params.id;
  if (id === undefined || id.length === 0) throw HttpError.notFound('Project not found.');
  return jsonSuccess(await changeProjectPublication(context.env, githubUserId, id, publish), { requestId: context.requestId });
}

async function handleDelete(context: RequestContext): Promise<Response> {
  const githubUserId = await requireWriteSession(context);
  const id = context.params.id;
  if (id === undefined || id.length === 0) throw HttpError.notFound('Project not found.');
  await deleteAdminProject(context.env, githubUserId, id);
  return jsonSuccess({ deleted: true }, { requestId: context.requestId });
}

async function handleRestore(context: RequestContext): Promise<Response> {
  const githubUserId = await requireWriteSession(context);
  const id = context.params.id;
  if (id === undefined || id.length === 0) throw HttpError.notFound('Project not found.');
  return jsonSuccess(await restoreAdminProject(context.env, githubUserId, id), { requestId: context.requestId });
}
async function handlePermanentDelete(context: RequestContext): Promise<Response> {
  const user = await requireWriteSession(context);
  await permanentlyDeleteAdminProject(context.env, user, context.params.id ?? '');
  return jsonSuccess({ deleted: true, permanent: true }, { requestId: context.requestId });
}

async function handleArchive(context: RequestContext): Promise<Response> {
  const user = await requireWriteSession(context);
  return jsonSuccess(await archiveAdminProject(context.env, user, context.params.id ?? ''), { requestId: context.requestId });
}
async function handleUnarchive(context: RequestContext): Promise<Response> {
  const user = await requireWriteSession(context);
  return jsonSuccess(await restoreArchivedProject(context.env, user, context.params.id ?? ''), { requestId: context.requestId });
}

function safeAdminHandler(handler: RouteHandler): RouteHandler {
  return async (context) => {
    try {
      return await handler(context);
    } catch (error) {
      if (error instanceof HttpError) throw error;
      throw HttpError.serviceUnavailable('Unable to process the project request.', error);
    }
  };
}

export function registerAdminProjectRoutes(router: Router): void {
  router.get(`${API_BASE_PATH}/admin/projects`, safeAdminHandler(handleList));
  router.get(`${API_BASE_PATH}/admin/projects/stats`, safeAdminHandler(handleStats));
  router.get(`${API_BASE_PATH}/admin/projects/:id`, safeAdminHandler(handleDetail));
  router.post(`${API_BASE_PATH}/admin/projects`, safeAdminHandler(handleCreate));
  router.patch(`${API_BASE_PATH}/admin/projects/:id`, safeAdminHandler(handleUpdate));
  router.post(`${API_BASE_PATH}/admin/projects/:id/publish`, safeAdminHandler((context) => handlePublish(context, true)));
  router.post(`${API_BASE_PATH}/admin/projects/:id/unpublish`, safeAdminHandler((context) => handlePublish(context, false)));
  router.delete(`${API_BASE_PATH}/admin/projects/:id`, safeAdminHandler(handleDelete));
  router.post(`${API_BASE_PATH}/admin/projects/:id/restore`, safeAdminHandler(handleRestore));
  router.delete(`${API_BASE_PATH}/admin/projects/:id/permanent`, safeAdminHandler(handlePermanentDelete));
  router.post(`${API_BASE_PATH}/admin/projects/:id/archive`, safeAdminHandler(handleArchive));
  router.post(`${API_BASE_PATH}/admin/projects/:id/unarchive`, safeAdminHandler(handleUnarchive));
}
