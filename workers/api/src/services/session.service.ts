import {
  getAuthConfig,
} from '../config/env';
import {
  SESSION_COOKIE_NAME,
  SESSION_LIFETIME_SECONDS,
} from '../config/constants';
import { insertAdminSession } from '../repositories/admin-session.repository';
import { consumeLoginTicket } from './login-ticket.service';
import type { LoginTicketRow } from '../types/database';
import type { Env } from '../types/env';
import { generateSecureToken, sha256Hex } from '../utils/crypto';

const SESSION_TOKEN_BYTES = 32;
const SESSION_LIFETIME_MS = SESSION_LIFETIME_SECONDS * 1000;

export interface SessionExchangeResult {
  readonly csrfToken: string;
  readonly sessionCookie: string;
  readonly expiresAt: string;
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
