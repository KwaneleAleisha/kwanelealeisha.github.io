import { CSRF_TOKEN_HEADER } from '../config/constants';
import {
  hasRecoveredCsrfToken,
  resolveActiveAdminSession,
} from '../services/session.service';
import type { AdminSessionRow } from '../types/database';
import type { RequestContext } from '../types/api';
import type { RouteHandler } from '../router';
import { HttpError } from '../utils/http-error';
import { constantTimeEqualHex, sha256Hex } from '../utils/crypto';

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const CSRF_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export async function enforceCsrfProtection(
  context: RequestContext,
): Promise<AdminSessionRow | null> {
  const method = context.request.method.toUpperCase();
  if (!STATE_CHANGING_METHODS.has(method)) {
    return null;
  }

  if (context.origin === null || context.allowedOrigin === null) {
    throw HttpError.forbidden('CSRF validation failed.');
  }

  const session = await resolveActiveAdminSession(
    context.env,
    context.request.headers.get('Cookie'),
  );
  if (session === null) {
    throw HttpError.unauthorized();
  }

  const csrfToken = context.request.headers.get(CSRF_TOKEN_HEADER);
  if (csrfToken === null || !CSRF_TOKEN_PATTERN.test(csrfToken)) {
    throw HttpError.forbidden('CSRF validation failed.');
  }

  const csrfTokenHash = await sha256Hex(csrfToken);
  if (
    !constantTimeEqualHex(csrfTokenHash, session.csrf_token_hash) &&
    !(await hasRecoveredCsrfToken(context.env, session, csrfTokenHash))
  ) {
    throw HttpError.forbidden('CSRF validation failed.');
  }

  return session;
}

export function withCsrfProtection(handler: RouteHandler): RouteHandler {
  return async (context) => {
    await enforceCsrfProtection(context);
    return handler(context);
  };
}
