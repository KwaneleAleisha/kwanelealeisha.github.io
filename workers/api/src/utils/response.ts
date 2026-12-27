import { REQUEST_ID_HEADER } from '../config/constants';
import type {
  ApiErrorBody,
  ApiErrorDetail,
  ApiErrorResponse,
  ApiSuccessResponse,
  ErrorCode,
} from '../types/api';

export interface ResponseOptions {
  readonly status?: number;
  readonly requestId: string;
  readonly headers?: HeadersInit;
}

export interface ErrorResponseOptions {
  readonly status: number;
  readonly requestId: string;
  readonly headers?: HeadersInit;
}

export function applySecurityHeaders(headers: Headers): void {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Cache-Control', 'no-store');
}

function buildBaseHeaders(requestId: string, extra?: HeadersInit): Headers {
  const headers = new Headers(extra);
  headers.set(REQUEST_ID_HEADER, requestId);
  applySecurityHeaders(headers);
  return headers;
}

export function jsonSuccess(
  data: unknown,
  options: ResponseOptions,
): Response {
  const body: ApiSuccessResponse<unknown> = {
    success: true,
    data,
    meta: {
      requestId: options.requestId,
    },
  };

  const headers = buildBaseHeaders(options.requestId, options.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');

  return new Response(JSON.stringify(body), {
    status: options.status ?? 200,
    headers,
  });
}

export function jsonError(
  error: {
    readonly code: ErrorCode;
    readonly message: string;
    readonly details?: readonly ApiErrorDetail[];
  },
  options: ErrorResponseOptions,
): Response {
  const errorBody: ApiErrorBody = {
    code: error.code,
    message: error.message,
    ...(error.details !== undefined ? { details: error.details } : {}),
  };

  const body: ApiErrorResponse = {
    success: false,
    error: errorBody,
    meta: {
      requestId: options.requestId,
    },
  };

  const headers = buildBaseHeaders(options.requestId, options.headers);
  headers.set('Content-Type', 'application/json; charset=utf-8');

  return new Response(JSON.stringify(body), {
    status: options.status,
    headers,
  });
}

export function emptyResponse(options: ResponseOptions): Response {
  const headers = buildBaseHeaders(options.requestId, options.headers);
  return new Response(null, {
    status: options.status ?? 204,
    headers,
  });
}
