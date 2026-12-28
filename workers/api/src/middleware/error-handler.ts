import { getRuntimeConfig } from '../config/env';
import type { Env } from '../types/env';
import { HttpError } from '../utils/http-error';
import { logError, logWarn } from '../utils/logger';
import { jsonError } from '../utils/response';
import type { CorsEvaluation } from './cors';
import { applyCorsHeaders } from './cors';

export function handleError(
  error: unknown,
  requestId: string,
  env: Env,
  cors: CorsEvaluation,
): Response {
  const { environment } = getRuntimeConfig(env);

  if (error instanceof HttpError) {
    const isServerError = error.status >= 500;
    const logPayload = {
      event: 'http_error',
      requestId,
      environment,
      status: error.status,
      code: error.code,
    };

    if (isServerError) {
      logError(logPayload);
    } else {
      logWarn(logPayload);
    }

    const safeMessage =
      error.expose && !isServerError
        ? error.publicMessage
        : error.status === 503
          ? error.publicMessage
          : 'An unexpected error occurred.';

    const response = jsonError(
      {
        code: error.code,
        message: safeMessage,
        ...(error.expose && error.details !== undefined
          ? { details: error.details }
          : {}),
      },
      {
        status: error.status,
        requestId,
        ...(error.headers !== undefined ? { headers: error.headers } : {}),
      },
    );

    return applyCorsHeaders(response, cors);
  }

  const diagnosticPayload = env.ENVIRONMENT === 'development' || env.ENVIRONMENT === 'test'
    ? {
        errorMessage: error instanceof Error ? error.message : 'Unknown error value.',
        ...(error instanceof Error && error.stack !== undefined
          ? { errorStack: error.stack }
          : {}),
      }
    : {};

  logError({
    event: 'unhandled_error',
    requestId,
    environment,
    errorName: error instanceof Error ? error.name : 'UnknownError',
    ...diagnosticPayload,
  });

  const response = jsonError(
    {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred.',
    },
    { status: 500, requestId },
  );

  return applyCorsHeaders(response, cors);
}
