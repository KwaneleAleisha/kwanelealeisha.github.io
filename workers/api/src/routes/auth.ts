import { API_BASE_PATH } from '../config/constants';
import type { Router } from '../router';
import {
  buildFrontendLoginTicketRedirect,
  completeGitHubAuthorization,
  startGitHubAuthorization,
} from '../services/github-auth.service';
import {
  enforceCsrfProtection,
} from '../middleware/csrf';
import {
  buildClearedSessionCookie,
  exchangeLoginTicket,
  recoverCsrfToken,
  revokeSession,
  validateSession,
} from '../services/session.service';
import type { RequestContext } from '../types/api';
import { HttpError } from '../utils/http-error';
import { applySecurityHeaders, jsonSuccess } from '../utils/response';

function redirectResponse(
  location: string,
  requestId: string,
): Response {
  const headers = new Headers({ Location: location });
  headers.set('X-Request-Id', requestId);
  applySecurityHeaders(headers);
  return new Response(null, { status: 302, headers });
}

async function handleGitHubAuthorization(
  context: RequestContext,
): Promise<Response> {
  const { authorizationUrl } = await startGitHubAuthorization(context.env);
  return redirectResponse(authorizationUrl, context.requestId);
}

async function handleGitHubCallback(
  context: RequestContext,
): Promise<Response> {
  const state = context.url.searchParams.get('state');
  const code = context.url.searchParams.get('code') ?? '';
  const callbackError = context.url.searchParams.get('error');

  if (state === null) {
    throw HttpError.badRequest('Invalid GitHub authentication callback.');
  }

  const result = await completeGitHubAuthorization(
    context.env,
    state,
    code,
    fetch,
    callbackError,
  );
  return redirectResponse(
    buildFrontendLoginTicketRedirect(context.env, result.loginTicket),
    context.requestId,
  );
}

interface SessionExchangeRequest {
  readonly ticket?: unknown;
}

async function readSessionExchangeRequest(
  request: Request,
): Promise<string> {
  const contentType = request.headers.get('Content-Type');
  const mediaType = contentType?.split(';')[0]?.trim();
  if (mediaType !== 'application/json') {
    throw HttpError.badRequest('Invalid session exchange request.');
  }

  let body: unknown;
  try {
    body = await request.json<unknown>();
  } catch {
    throw HttpError.badRequest('Invalid session exchange request.');
  }

  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    throw HttpError.badRequest('Invalid session exchange request.');
  }

  const ticket = (body as SessionExchangeRequest).ticket;
  if (typeof ticket !== 'string') {
    throw HttpError.badRequest('Invalid session exchange request.');
  }

  return ticket;
}

async function handleSessionExchange(
  context: RequestContext,
): Promise<Response> {
  const ticket = await readSessionExchangeRequest(context.request);
  const result = await exchangeLoginTicket(context.env, ticket);
  if (result === null) {
    throw HttpError.forbidden('The login ticket is invalid or unavailable.');
  }

  return jsonSuccess(
    { csrfToken: result.csrfToken, expiresAt: result.expiresAt },
    {
      requestId: context.requestId,
      headers: { 'Set-Cookie': result.sessionCookie },
    },
  );
}

async function handleSessionValidation(
  context: RequestContext,
): Promise<Response> {
  const session = await validateSession(
    context.env,
    context.request.headers.get('Cookie'),
  );
  if (session === null) {
    throw HttpError.unauthorized();
  }

  return jsonSuccess(session, { requestId: context.requestId });
}

async function handleLogout(
  context: RequestContext,
): Promise<Response> {
  const session = await enforceCsrfProtection(context);
  if (session === null) {
    throw HttpError.unauthorized();
  }

  const revoked = await revokeSession(context.env, session);
  if (!revoked) {
    throw HttpError.unauthorized();
  }

  return jsonSuccess(
    { loggedOut: true },
    {
      requestId: context.requestId,
      headers: { 'Set-Cookie': buildClearedSessionCookie() },
    },
  );
}

async function handleCsrfRecovery(
  context: RequestContext,
): Promise<Response> {
  if (context.origin === null || context.allowedOrigin === null) {
    throw HttpError.forbidden('CSRF token recovery requires an allowed origin.');
  }

  const result = await recoverCsrfToken(
    context.env,
    context.request.headers.get('Cookie'),
  );
  if (result === null) {
    throw HttpError.unauthorized();
  }

  return jsonSuccess(result, { requestId: context.requestId });
}

export function registerAuthRoutes(router: Router): void {
  router.get(`${API_BASE_PATH}/auth/github`, handleGitHubAuthorization);
  router.get(
    `${API_BASE_PATH}/auth/github/callback`,
    handleGitHubCallback,
  );
  router.post(
    `${API_BASE_PATH}/auth/session/exchange`,
    handleSessionExchange,
  );
  router.get(
    `${API_BASE_PATH}/auth/session`,
    handleSessionValidation,
  );
  router.post(`${API_BASE_PATH}/auth/session/csrf`, handleCsrfRecovery);
  router.post(`${API_BASE_PATH}/auth/logout`, handleLogout);
}
