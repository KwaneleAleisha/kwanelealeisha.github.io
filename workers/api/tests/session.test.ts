import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  SESSION_COOKIE_NAME,
  SESSION_LIFETIME_SECONDS,
} from '../src/config/constants';
import { createLoginTicket } from '../src/services/login-ticket.service';
import { sha256Hex } from '../src/utils/crypto';
import type { Env } from '../src/types/env';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';
import { fetchWorker } from './helpers/worker';

const authEnv: Env = {
  ...env,
  GITHUB_CLIENT_ID: 'github-client-id',
  GITHUB_CLIENT_SECRET: 'github-client-secret',
  SESSION_SECRET: 's'.repeat(64),
  ADMIN_GITHUB_USER_IDS: '202992844,110722193',
};

interface SessionExchangeData {
  readonly csrfToken: string;
  readonly expiresAt: string;
}

async function clearAuthenticationRecords(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM admin_sessions'),
    env.DB.prepare('DELETE FROM login_tickets'),
  ]);
}

async function exchangeTicket(
  ticket: string,
  overrideEnv: Env = authEnv,
): Promise<Response> {
  return fetchWorker(
    new Request('https://api.example.test/api/v1/auth/session/exchange', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://kwanelealeisha.github.io',
      },
      body: JSON.stringify({ ticket }),
    }),
    overrideEnv,
  );
}

function getCookieValue(setCookie: string): string {
  const firstPart = setCookie.split(';')[0] ?? '';
  const separator = firstPart.indexOf('=');
  return firstPart.slice(separator + 1);
}

beforeEach(async () => {
  await clearAuthenticationRecords();
});

describe('session exchange', () => {
  it('consumes a valid ticket, creates a hashed session, and sets a secure cookie', async () => {
    const ticket = await createLoginTicket(
      authEnv,
      '202992844',
      'approved-admin',
    );

    const response = await exchangeTicket(ticket.ticket);
    const body = await response.json<ApiSuccessResponse<SessionExchangeData>>();
    const setCookie = response.headers.get('Set-Cookie');

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.csrfToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.data.expiresAt).toBeTruthy();
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain(`Max-Age=${String(SESSION_LIFETIME_SECONDS)}`);
    expect(setCookie).toContain('Path=/api/v1');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=None');
    expect(setCookie).toContain('Partitioned');

    const sessionToken = getCookieValue(setCookie ?? '');
    const session = await env.DB
      .prepare('SELECT * FROM admin_sessions')
      .first<{
        id: string;
        github_user_id: string;
        github_login: string;
        csrf_token_hash: string;
        expires_at: string;
        revoked_at: string | null;
      }>();

    expect(session?.id).toBe(await sha256Hex(sessionToken));
    expect(session?.id).not.toBe(sessionToken);
    expect(session?.github_user_id).toBe('202992844');
    expect(session?.github_login).toBe('approved-admin');
    expect(session?.csrf_token_hash).toBe(
      await sha256Hex(body.data.csrfToken),
    );
    expect(session?.csrf_token_hash).not.toBe(body.data.csrfToken);
    expect(session?.revoked_at).toBeNull();
    expect(JSON.stringify(body)).not.toContain(sessionToken);
  });

  it('rejects malformed and unknown tickets without creating a session', async () => {
    const malformed = await exchangeTicket('not-a-login-ticket');
    const unknown = await exchangeTicket('A'.repeat(43));

    expect(malformed.status).toBe(403);
    expect(unknown.status).toBe(403);
    const sessions = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM admin_sessions')
      .first<{ count: number }>();
    expect(sessions?.count).toBe(0);
  });

  it('rejects an expired ticket without creating a session', async () => {
    const ticket = await createLoginTicket(
      authEnv,
      '110722193',
      'second-admin',
      new Date('2020-01-01T00:00:00.000Z'),
    );

    const response = await exchangeTicket(ticket.ticket);

    expect(response.status).toBe(403);
    const sessions = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM admin_sessions')
      .first<{ count: number }>();
    expect(sessions?.count).toBe(0);
  });

  it('rejects replayed tickets and creates only one session', async () => {
    const ticket = await createLoginTicket(
      authEnv,
      '202992844',
      'approved-admin',
    );

    const first = await exchangeTicket(ticket.ticket);
    const replay = await exchangeTicket(ticket.ticket);

    expect(first.status).toBe(200);
    expect(replay.status).toBe(403);
    const sessions = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM admin_sessions')
      .first<{ count: number }>();
    expect(sessions?.count).toBe(1);
  });

  it('allows only one concurrent exchange to consume a ticket', async () => {
    const ticket = await createLoginTicket(
      authEnv,
      '110722193',
      'second-admin',
    );

    const responses = await Promise.all([
      exchangeTicket(ticket.ticket),
      exchangeTicket(ticket.ticket),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([200, 403]);
    const sessions = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM admin_sessions')
      .first<{ count: number }>();
    expect(sessions?.count).toBe(1);
  });

  it('returns a safe error when the session database fails', async () => {
    const failingEnv: Env = {
      ...authEnv,
      DB: {
        prepare: () => {
          throw new Error('SESSION_DATABASE_SECRET');
        },
      } as unknown as D1Database,
    };

    const response = await exchangeTicket('A'.repeat(43), failingEnv);
    const body = await response.json<ApiErrorResponse>();

    expect(response.status).toBe(500);
    expect(body.error.message).toBe('An unexpected error occurred.');
    expect(JSON.stringify(body)).not.toContain('SESSION_DATABASE_SECRET');
  });
});
