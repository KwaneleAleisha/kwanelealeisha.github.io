import {
  getAuthConfig,
} from '../config/env';
import {
  SESSION_COOKIE_NAME,
  SESSION_LIFETIME_SECONDS,
} from '../config/constants';
import {
  deleteExpiredAdminSessionCsrfTokens,
  findActiveAdminSession,
  insertAdminSessionCsrfToken,
  listAdminSessionCsrfTokenHashes,
  insertAdminSession,
  revokeAdminSession,
} from '../repositories/admin-session.repository';
import { consumeLoginTicket } from './login-ticket.service';
import type { AdminSessionRow, LoginTicketRow } from '../types/database';
import type { Env } from '../types/env';
import { constantTimeEqualHex, generateSecureToken, sha256Hex } from '../utils/crypto';

const SESSION_TOKEN_BYTES = 32;
const SESSION_LIFETIME_MS = SESSION_LIFETIME_SECONDS * 1000;
const SESSION_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface SessionExchangeResult {
  readonly csrfToken: string;
  readonly sessionCookie: string;
  readonly expiresAt: string;
}

export interface ValidatedSession {
  readonly githubUserId: string;
  readonly githubLogin: string;
  readonly expiresAt: string;
}

export interface CsrfTokenRecoveryResult {
  readonly csrfToken: string;
}

function buildSessionCookie(sessionToken: string): string {
  return [
    `${SESSION_COOKIE_NAME}=${sessionToken}`,
    `Max-Age=${String(SESSION_LIFETIME_SECONDS)}`,
    'Path=/api/v1',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
}

export function buildClearedSessionCookie(): string {
  return [
    `${SESSION_COOKIE_NAME}=`,
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
    'Path=/api/v1',
    'HttpOnly',
    'Secure',
    'SameSite=None',
    'Partitioned',
  ].join('; ');
}

async function createSession(
  env: Env,
  ticket: LoginTicketRow,
  currentTime: Date,
): Promise<SessionExchangeResult | null> {
  const { adminGithubUserIds } = getAuthConfig(env);
  if (!adminGithubUserIds.includes(ticket.github_user_id)) {
    return null;
  }

  const sessionToken = generateSecureToken(SESSION_TOKEN_BYTES);
  const csrfToken = generateSecureToken(SESSION_TOKEN_BYTES);
  const createdAt = currentTime.toISOString();
  const expiresAt = new Date(
    currentTime.getTime() + SESSION_LIFETIME_MS,
  ).toISOString();

  await insertAdminSession(env.DB, {
    id: await sha256Hex(sessionToken),
    github_user_id: ticket.github_user_id,
    github_login: ticket.github_login,
    csrf_token_hash: await sha256Hex(csrfToken),
    created_at: createdAt,
    expires_at: expiresAt,
    revoked_at: null,
  });

  return {
    csrfToken,
    sessionCookie: buildSessionCookie(sessionToken),
    expiresAt,
  };
}

export async function exchangeLoginTicket(
  env: Env,
  ticketValue: string,
  currentTime = new Date(),
): Promise<SessionExchangeResult | null> {
  const ticket = await consumeLoginTicket(env, ticketValue, currentTime);
  if (ticket === null) {
    return null;
  }

  return createSession(env, ticket, currentTime);
}

function parseSessionCookie(cookieHeader: string | null): string | null {
  if (cookieHeader === null || cookieHeader.length === 0) {
    return null;
  }

  const cookieName = `${SESSION_COOKIE_NAME}=`;
  const matches = cookieHeader
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(cookieName));

  if (matches.length !== 1) {
    return null;
  }

  const value = matches[0]?.slice(cookieName.length);
  return value !== undefined && SESSION_TOKEN_PATTERN.test(value)
    ? value
    : null;
}

export async function validateSession(
  env: Env,
  cookieHeader: string | null,
  currentTime = new Date(),
): Promise<ValidatedSession | null> {
  const session = await resolveActiveAdminSession(env, cookieHeader, currentTime);
  if (session === null) {
    return null;
  }

  return {
    githubUserId: session.github_user_id,
    githubLogin: session.github_login,
    expiresAt: session.expires_at,
  };
}

export async function resolveActiveAdminSession(
  env: Env,
  cookieHeader: string | null,
  currentTime = new Date(),
): Promise<AdminSessionRow | null> {
  const sessionToken = parseSessionCookie(cookieHeader);
  if (sessionToken === null) {
    return null;
  }

  const { adminGithubUserIds } = getAuthConfig(env);
  const session = await findActiveAdminSession(
    env.DB,
    await sha256Hex(sessionToken),
    currentTime.toISOString(),
  );

  if (
    session === null ||
    !adminGithubUserIds.includes(session.github_user_id)
  ) {
    return null;
  }

  return session;
}

export async function revokeSession(
  env: Env,
  session: AdminSessionRow,
  currentTime = new Date(),
): Promise<boolean> {
  return revokeAdminSession(
    env.DB,
    session.id,
    currentTime.toISOString(),
  );
}

export async function recoverCsrfToken(
  env: Env,
  cookieHeader: string | null,
  currentTime = new Date(),
): Promise<CsrfTokenRecoveryResult | null> {
  await deleteExpiredAdminSessionCsrfTokens(env.DB, currentTime.toISOString());
  const session = await resolveActiveAdminSession(env, cookieHeader, currentTime);
  if (session === null) {
    return null;
  }

  const csrfToken = generateSecureToken(SESSION_TOKEN_BYTES);
  await insertAdminSessionCsrfToken(
    env.DB,
    session.id,
    await sha256Hex(csrfToken),
    currentTime.toISOString(),
    session.expires_at,
  );

  return { csrfToken };
}

export async function hasRecoveredCsrfToken(
  env: Env,
  session: AdminSessionRow,
  csrfTokenHash: string,
): Promise<boolean> {
  const hashes = await listAdminSessionCsrfTokenHashes(env.DB, session.id);
  return hashes.some((hash) => constantTimeEqualHex(hash, csrfTokenHash));
}
