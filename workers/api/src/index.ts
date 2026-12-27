import {
  applyCorsHeaders,
  evaluateCors,
  handleCorsPreflight,
} from './middleware/cors';
import { handleError } from './middleware/error-handler';
import { getOrCreateRequestId } from './middleware/request-id';
import { Router } from './router';
import { registerAuthRoutes } from './routes/auth';
import { registerHealthRoutes } from './routes/health';
import { registerProjectRoutes } from './routes/projects';
import { registerAdminProjectRoutes } from './routes/admin-projects';
import { registerMediaRoutes } from './routes/media';
import type { RequestContext } from './types/api';
import type { Env } from './types/env';
import { HttpError } from './utils/http-error';

export function createRouter(): Router {
  const router = new Router();
  registerAuthRoutes(router);
  registerHealthRoutes(router);
  registerProjectRoutes(router);
  registerAdminProjectRoutes(router);
  registerMediaRoutes(router);
  return router;
}

const router = createRouter();

const worker: ExportedHandler<Env> = {
  async fetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    const requestId = getOrCreateRequestId(request);
    const cors = evaluateCors(request, env);

    try {
      const runtimeDatabase = (env as unknown as Record<string, unknown>).DB;
      if (env.ENVIRONMENT === 'production' && runtimeDatabase === undefined) {
        throw HttpError.serviceUnavailable('Production database is not configured.');
      }

      if (request.method.toUpperCase() === 'OPTIONS') {
        return handleCorsPreflight(request, cors, requestId);
      }

      if (cors.isCorsRequest && !cors.allowed) {
        throw HttpError.forbidden(
          'Origin is not permitted.',
          'CORS_ORIGIN_REJECTED',
        );
      }

      const url = new URL(request.url);
      const match = router.match(request.method, url.pathname);

      const context: RequestContext = {
        request,
        env,
        ctx,
        url,
        params: match.params,
        requestId,
        origin: cors.origin,
        allowedOrigin: cors.allowedOrigin,
      };

      const response = await match.handler(context);
      return applyCorsHeaders(response, cors);
    } catch (error) {
      return handleError(error, requestId, env, cors);
    }
  },
};

export default worker;
