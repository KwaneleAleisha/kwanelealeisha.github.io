import { API_BASE_PATH } from '../config/constants';
import type { Router } from '../router';
import {
  getPublishedProjectBySlug,
  getPublishedProjects,
} from '../services/project.service';
import type { RequestContext } from '../types/api';
import { HttpError } from '../utils/http-error';
import { jsonSuccess } from '../utils/response';

async function handleListPublishedProjects(
  context: RequestContext,
): Promise<Response> {
  const data = await getPublishedProjects(context.env, context.url.searchParams);
  return jsonSuccess(data, { requestId: context.requestId });
}

async function handleGetPublishedProject(
  context: RequestContext,
): Promise<Response> {
  const slug = context.params.slug;
  if (slug === undefined) {
    throw HttpError.notFound('Project not found.');
  }

  const data = await getPublishedProjectBySlug(context.env, slug);
  return jsonSuccess(data, { requestId: context.requestId });
}

export function registerProjectRoutes(router: Router): void {
  router.get(`${API_BASE_PATH}/projects`, handleListPublishedProjects);
  router.get(`${API_BASE_PATH}/projects/:slug`, handleGetPublishedProject);
}
