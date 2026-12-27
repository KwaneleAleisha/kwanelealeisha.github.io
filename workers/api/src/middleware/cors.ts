import {
  ALLOWED_CORS_HEADERS,
  ALLOWED_CORS_METHODS,
  CORS_MAX_AGE_SECONDS,
  EXPOSED_CORS_HEADERS,
} from '../config/constants';
import { getRuntimeConfig, isOriginAllowed } from '../config/env';
import type { Env } from '../types/env';
import { emptyResponse, jsonError } from '../utils/response';

export interface CorsEvaluation {
  readonly origin: string | null;
  readonly allowedOrigin: string | null;
  readonly isCorsRequest: boolean;
  readonly allowed: boolean;
}

const ALLOWED_HEADERS_LOWER = new Set<string>(
  ALLOWED_CORS_HEADERS.map((header) => header.toLowerCase()),
);

const ALLOWED_METHODS_SET = new Set<string>(ALLOWED_CORS_METHODS);

function appendVary(headers: Headers, value: string): void {
  const existing = headers.get('Vary');
  if (!existing) {
    headers.set('Vary', value);
    return;
  }

  const tokens = new Set(
    existing
      .split(',')
      .map((part) => part.trim())
      .filter((part) => part.length > 0),
  );
  tokens.add(value);
  headers.set('Vary', [...tokens].join(', '));
}

export function evaluateCors(request: Request, env: Env): CorsEvaluation {
  const origin = request.headers.get('Origin');

  if (origin === null) {
    return {
      origin: null,
      allowedOrigin: null,
      isCorsRequest: false,
      allowed: true,
    };
  }

  const { allowedOrigins } = getRuntimeConfig(env);
  const allowed = isOriginAllowed(origin, allowedOrigins);

  return {
    origin,
    allowedOrigin: allowed ? origin : null,
    isCorsRequest: true,
    allowed,
  };
}

export function applyCorsHeaders(
  response: Response,
  cors: CorsEvaluation,
): Response {
  const headers = new Headers(response.headers);
  appendVary(headers, 'Origin');

  if (cors.allowedOrigin !== null) {
    headers.set('Access-Control-Allow-Origin', cors.allowedOrigin);
    headers.set('Access-Control-Allow-Credentials', 'true');
    headers.set(
      'Access-Control-Expose-Headers',
      EXPOSED_CORS_HEADERS.join(', '),
    );
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function areRequestedHeadersAllowed(rawHeaderList: string | null): boolean {
  if (rawHeaderList === null || rawHeaderList.trim().length === 0) {
    return true;
  }

  const requestedHeaders = rawHeaderList
    .split(',')
    .map((header) => header.trim().toLowerCase())
    .filter((header) => header.length > 0);

  return requestedHeaders.every((header) => ALLOWED_HEADERS_LOWER.has(header));
}

export function handleCorsPreflight(
  request: Request,
  cors: CorsEvaluation,
  requestId: string,
): Response {
  const headers = new Headers();
  appendVary(headers, 'Origin');
  appendVary(headers, 'Access-Control-Request-Method');
  appendVary(headers, 'Access-Control-Request-Headers');

  if (!cors.isCorsRequest || !cors.allowed || cors.allowedOrigin === null) {
    return jsonError(
      {
        code: 'CORS_ORIGIN_REJECTED',
        message: 'Origin is not permitted.',
      },
      { status: 403, requestId, headers },
    );
  }

  const requestedMethod = request.headers
    .get('Access-Control-Request-Method')
    ?.trim()
    .toUpperCase();

  if (
    requestedMethod === undefined ||
    !ALLOWED_METHODS_SET.has(requestedMethod)
  ) {
    return jsonError(
      {
        code: 'METHOD_NOT_ALLOWED',
        message: 'Requested CORS method is not allowed.',
      },
      { status: 405, requestId, headers },
    );
  }

  const requestedHeaders = request.headers.get(
    'Access-Control-Request-Headers',
  );
  if (!areRequestedHeadersAllowed(requestedHeaders)) {
    return jsonError(
      {
        code: 'FORBIDDEN',
        message: 'Requested CORS header is not allowed.',
      },
      { status: 403, requestId, headers },
    );
  }

  headers.set('Access-Control-Allow-Origin', cors.allowedOrigin);
  headers.set('Access-Control-Allow-Credentials', 'true');
  headers.set('Access-Control-Allow-Methods', ALLOWED_CORS_METHODS.join(', '));
  headers.set('Access-Control-Allow-Headers', ALLOWED_CORS_HEADERS.join(', '));
  headers.set('Access-Control-Max-Age', String(CORS_MAX_AGE_SECONDS));
  headers.set('Access-Control-Expose-Headers', EXPOSED_CORS_HEADERS.join(', '));

  return emptyResponse({ status: 204, requestId, headers });
}
