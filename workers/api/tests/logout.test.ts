import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  CSRF_TOKEN_HEADER,
  SESSION_COOKIE_NAME,
} from '../src/config/constants';
import { insertAdminSession } from '../src/repositories/admin-session.repository';
import { sha256Hex, generateSecureToken } from '../src/utils/crypto';
import type { ApiErrorResponse, ApiSuccessResponse } from '../src/types/api';
import type { Env } from '../src/types/env';
import { fetchWorker } from './helpers/worker';

const authEnv: Env = {
  ...env,
  GITHUB_CLIENT_ID: 'github-client-id',
  GITHUB_CLIENT_SECRET: 'github-client-secret',
  GITHUB_OAUTH_CALLBACK_URL: 'https://api.example.test/api/v1/auth/github/callback',
  SESSION_SECRET: 's'.repeat(64),
  ADMIN_GITHUB_USER_IDS: '202992844,110722193',
};

interface TestSession {
  readonly sessionToken: string;
  readonly csrfToken: string;
  readonly sessionHash: string;
  readonly csrfHash: string;
}

async function clearSessions(): Promise<void> {
  await env.DB.prepare('DELETE FROM admin_sessions').run();
}

async function createSession(
  expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  revokedAt: string | null = null,
): Promise<TestSession> {
  const sessionToken = generateSecureToken(32);
  const csrfToken = generateSecureToken(32);
  const sessionHash = await sha256Hex(sessionToken);
  const csrfHash = await sha256Hex(csrfToken);
  await insertAdminSession(env.DB, {
    id: sessionHash,
    github_user_id: '202992844',
    github_login: 'approved-admin',
    csrf_token_hash: csrfHash,
    created_at: new Date('2026-12-27T10:00:00.000Z').toISOString(),
    expires_at: expiresAt,
    revoked_at: revokedAt,
  });
  return { sessionToken, csrfToken, sessionHash, csrfHash };
}

async function logout(
  session: TestSession,
  overrideEnv: Env = authEnv,
  origin = 'https://kwanelealeisha.github.io',
  csrfToken: string | null = session.csrfToken,
): Promise<Response> {
  const headers = new Headers({
    Origin: origin,
    Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
  });
  if (csrfToken !== null) {
    headers.set(CSRF_TOKEN_HEADER, csrfToken);
  }

  return fetchWorker(
    new Request('https://api.example.test/api/v1/auth/logout', {
      method: 'POST',
      headers,
    }),
    overrideEnv,
  );
}

beforeEach(async () => {
  await clearSessions();
});

describe('logout and session revocation', () => {
  it('revokes the active session and clears the approved cookie', async () => {
    const session = await createSession();

    const response = await logout(session);
    const body = await response.json<ApiSuccessResponse<{ loggedOut: boolean }>>();
    const setCookie = response.headers.get('Set-Cookie');

    expect(response.status).toBe(200);
    expect(body.data.loggedOut).toBe(true);
    expect(setCookie).toContain(`${SESSION_COOKIE_NAME}=`);
    expect(setCookie).toContain('Max-Age=0');
    expect(setCookie).toContain('Expires=Thu, 01 Jan 1970 00:00:00 GMT');
    expect(setCookie).toContain('Path=/api/v1');
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('Secure');
    expect(setCookie).toContain('SameSite=None');
    expect(setCookie).toContain('Partitioned');

    const stored = await env.DB
      .prepare('SELECT revoked_at FROM admin_sessions WHERE id = ?')
      .bind(session.sessionHash)
      .first<{ revoked_at: string | null }>();
    expect(stored?.revoked_at).toBeTruthy();

    const validation = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session', {
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      }),
      authEnv,
    );
    expect(validation.status).toBe(401);
    expect(JSON.stringify(body)).not.toContain(session.sessionToken);
    expect(JSON.stringify(body)).not.toContain(session.sessionHash);
    expect(JSON.stringify(body)).not.toContain(session.csrfToken);
    expect(JSON.stringify(body)).not.toContain(session.csrfHash);
  });

  it('rejects missing session cookies and expired or revoked sessions', async () => {
    const missing = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          [CSRF_TOKEN_HEADER]: generateSecureToken(32),
        },
      }),
      authEnv,
    );
    const expired = await createSession('2020-01-01T00:00:00.000Z');
    const expiredResponse = await logout(expired);
    const revoked = await createSession(
      new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      '2026-12-27T10:05:00.000Z',
    );
    const revokedResponse = await logout(revoked);

    expect(missing.status).toBe(401);
    expect(expiredResponse.status).toBe(401);
    expect(revokedResponse.status).toBe(401);
  });

  it('rejects missing and invalid CSRF tokens', async () => {
    const session = await createSession();
    const missing = await logout(session, authEnv, undefined, null);
    const invalid = await logout(session, authEnv, undefined, 'wrong-token');

    expect(missing.status).toBe(403);
    expect(invalid.status).toBe(403);
  });

  it('rejects disallowed origins without revoking the session', async () => {
    const session = await createSession();

    const response = await logout(session, authEnv, 'https://evil.example');
    const stored = await env.DB
      .prepare('SELECT revoked_at FROM admin_sessions WHERE id = ?')
      .bind(session.sessionHash)
      .first<{ revoked_at: string | null }>();
    const body = await response.json<ApiErrorResponse>();

    expect(response.status).toBe(403);
    expect(body.error.code).toBe('CORS_ORIGIN_REJECTED');
    expect(stored?.revoked_at).toBeNull();
  });

  it('does not report success when the database fails', async () => {
    const session = await createSession();
    const failingEnv: Env = {
      ...authEnv,
      DB: {
        prepare: () => {
          throw new Error('LOGOUT_DATABASE_SECRET');
        },
      } as unknown as D1Database,
    };

    const response = await logout(session, failingEnv);
    const body = await response.json<ApiErrorResponse>();

    expect(response.status).toBe(500);
    expect(body.error.message).toBe('An unexpected error occurred.');
    expect(JSON.stringify(body)).not.toContain('LOGOUT_DATABASE_SECRET');
    expect(response.headers.get('Set-Cookie')).toBeNull();
  });
});
