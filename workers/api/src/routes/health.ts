import { API_BASE_PATH } from '../config/constants';
import type { Router } from '../router';
import {
  getDatabaseHealthStatus,
  getHealthStatus,
} from '../services/health.service';
import type { RequestContext } from '../types/api';
import { jsonSuccess } from '../utils/response';

function handleHealthCheck(context: RequestContext): Response {
  const data = getHealthStatus(context.env);
  return jsonSuccess(data, { requestId: context.requestId });
}

async function handleDatabaseHealthCheck(
  context: RequestContext,
): Promise<Response> {
  const data = await getDatabaseHealthStatus(context.env);
  return jsonSuccess(data, { requestId: context.requestId });
}

export function registerHealthRoutes(router: Router): void {
  router.get(`${API_BASE_PATH}/health`, handleHealthCheck);
  router.get(`${API_BASE_PATH}/health/database`, handleDatabaseHealthCheck);
}
