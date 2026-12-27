import { createExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { SESSION_COOKIE_NAME, CSRF_TOKEN_HEADER } from '../src/config/constants';
import { insertAdminSession } from '../src/repositories/admin-session.repository';
import { enforceCsrfProtection } from '../src/middleware/csrf';
import type { Env } from '../src/types/env';
import type { RequestContext } from '../src/types/api';
import { generateSecureToken, sha256Hex } from '../src/utils/crypto';
import { fetchWorker } from './helpers/worker';

const authEnv: Env = {
  ...env,
  GITHUB_CLIENT_ID: 'github-client-id',
  GITHUB_CLIENT_SECRET: 'github-client-secret',
  GITHUB_OAUTH_CALLBACK_URL: 'https://api.example.test/api/v1/auth/github/callback',
  SESSION_SECRET: 's'.repeat(64),
  ADMIN_GITHUB_USER_IDS: '202992844',
};

async function createSession(
  expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString(),
  revokedAt: string | null = null,
): Promise<{ sessionToken: string; csrfToken: string }> {
  const sessionToken = generateSecureToken(32);
  const csrfToken = generateSecureToken(32);
  await insertAdminSession(env.DB, {
    id: await sha256Hex(sessionToken),
    github_user_id: '202992844',
    github_login: 'approved-admin',
    csrf_token_hash: await sha256Hex(csrfToken),
    created_at: new Date('2026-12-27T10:00:00.000Z').toISOString(),
    expires_at: expiresAt,
    revoked_at: revokedAt,
  });
  return { sessionToken, csrfToken };
}

function requestContext(request: Request): RequestContext {
  const url = new URL(request.url);
  return {
    request,
    env: authEnv,
    ctx: createExecutionContext(),
    url,
    params: {},
    requestId: 'csrf-recovery-test',
    origin: request.headers.get('Origin'),
    allowedOrigin: request.headers.get('Origin') === 'https://kwanelealeisha.github.io'
      ? request.headers.get('Origin')
      : null,
  };
}

beforeEach(async () => {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM admin_session_csrf_tokens'),
    env.DB.prepare('DELETE FROM admin_sessions'),
  ]);
});

describe('CSRF token recovery', () => {
  it('recovers a token for an authenticated session and preserves the existing tab token', async () => {
    const session = await createSession();
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      }),
      authEnv,
    );

    expect(response.status).toBe(200);
    const body = await response.json<{ data: { csrfToken: string } }>();
    expect(body.data.csrfToken).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(body.data.csrfToken).not.toBe(session.csrfToken);

    const recoveredRequest = new Request('https://api.example.test/api/v1/admin/example', {
      method: 'POST',
      headers: {
        Origin: 'https://kwanelealeisha.github.io',
        Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        [CSRF_TOKEN_HEADER]: body.data.csrfToken,
      },
    });
    await expect(enforceCsrfProtection(requestContext(recoveredRequest))).resolves.toBeTruthy();

    const originalRequest = new Request('https://api.example.test/api/v1/admin/example', {
      method: 'POST',
      headers: {
        Origin: 'https://kwanelealeisha.github.io',
        Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        [CSRF_TOKEN_HEADER]: session.csrfToken,
      },
    });
    await expect(enforceCsrfProtection(requestContext(originalRequest))).resolves.toBeTruthy();

    const secondRecovery = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      }),
      authEnv,
    );
    const secondToken = (await secondRecovery.json<{ data: { csrfToken: string } }>()).data.csrfToken;
    expect(secondToken).not.toBe(body.data.csrfToken);
    const secondRequest = new Request('https://api.example.test/api/v1/admin/example', {
      method: 'POST',
      headers: {
        Origin: 'https://kwanelealeisha.github.io',
        Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        [CSRF_TOKEN_HEADER]: secondToken,
      },
    });
    await expect(enforceCsrfProtection(requestContext(secondRequest))).resolves.toBeTruthy();

    const tokenRows = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM admin_session_csrf_tokens WHERE session_id = ?')
      .bind(await sha256Hex(session.sessionToken))
      .first<{ count: number }>();
    expect(tokenRows?.count).toBe(2);
  });

  it('rejects unauthenticated, expired, and disallowed-origin recovery', async () => {
    const missing = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: { Origin: 'https://kwanelealeisha.github.io' },
      }),
      authEnv,
    );
    expect(missing.status).toBe(401);

    const session = await createSession();
    const disallowed = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://evil.example',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      }),
      authEnv,
    );
    expect(disallowed.status).toBe(403);

    const expired = await createSession('2020-01-01T00:00:00.000Z');
    const expiredResponse = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${expired.sessionToken}`,
        },
      }),
      authEnv,
    );
    expect(expiredResponse.status).toBe(401);

    const revoked = await createSession(
      new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      new Date().toISOString(),
    );
    const revokedResponse = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${revoked.sessionToken}`,
        },
      }),
      authEnv,
    );
    expect(revokedResponse.status).toBe(401);
  });

  it('removes expired recovered tokens while preserving valid tokens and rejecting invalid ones', async () => {
    const session = await createSession();
    const sessionHash = await sha256Hex(session.sessionToken);
    await env.DB.prepare(
      `INSERT INTO admin_session_csrf_tokens
       (session_id, token_hash, created_at, expires_at)
       VALUES (?, ?, ?, ?)`,
    ).bind(
      sessionHash,
      await sha256Hex(generateSecureToken(32)),
      new Date('2020-01-01T00:00:00.000Z').toISOString(),
      new Date('2020-01-01T00:00:00.000Z').toISOString(),
    ).run();

    const recovery = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      }),
      authEnv,
    );
    const token = (await recovery.json<{ data: { csrfToken: string } }>()).data.csrfToken;
    const rows = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM admin_session_csrf_tokens WHERE session_id = ?')
      .bind(sessionHash)
      .first<{ count: number }>();
    expect(rows?.count).toBe(1);

    const invalidRequest = new Request('https://api.example.test/api/v1/admin/example', {
      method: 'POST',
      headers: {
        Origin: 'https://kwanelealeisha.github.io',
        Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        [CSRF_TOKEN_HEADER]: generateSecureToken(32),
      },
    });
    await expect(enforceCsrfProtection(requestContext(invalidRequest))).rejects.toMatchObject({ status: 403 });

    const validRequest = new Request('https://api.example.test/api/v1/admin/example', {
      method: 'POST',
      headers: {
        Origin: 'https://kwanelealeisha.github.io',
        Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        [CSRF_TOKEN_HEADER]: token,
      },
    });
    await expect(enforceCsrfProtection(requestContext(validRequest))).resolves.toBeTruthy();
  });

  it('allows secure logout with a recovered token and then rejects the session', async () => {
    const session = await createSession();
    const recovery = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session/csrf', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      }),
      authEnv,
    );
    const token = (await recovery.json<{ data: { csrfToken: string } }>()).data.csrfToken;
    const logout = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/logout', {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
          [CSRF_TOKEN_HEADER]: token,
        },
      }),
      authEnv,
    );
    expect(logout.status).toBe(200);

    const validation = await fetchWorker(
      new Request('https://api.example.test/api/v1/auth/session', {
        headers: { Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}` },
      }),
      authEnv,
    );
    expect(validation.status).toBe(401);
  });
});
