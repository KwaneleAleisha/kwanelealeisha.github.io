import { createExecutionContext } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { CSRF_TOKEN_HEADER, SESSION_COOKIE_NAME } from '../src/config/constants';
import { insertAdminSession } from '../src/repositories/admin-session.repository';
import {
  enforceCsrfProtection,
  withCsrfProtection,
} from '../src/middleware/csrf';
import type { RequestContext } from '../src/types/api';
import type { Env } from '../src/types/env';
import { generateSecureToken, sha256Hex } from '../src/utils/crypto';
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

function buildContext(
  request: Request,
): RequestContext {
  const url = new URL(request.url);
  const origin = request.headers.get('Origin');
  return {
    request,
    env: authEnv,
    ctx: createExecutionContext(),
    url,
    params: {},
    requestId: 'csrf-test-request',
    origin,
    allowedOrigin: origin === 'https://kwanelealeisha.github.io' ? origin : null,
  };
}

function protectedPost(
  session: TestSession,
  csrfToken = session.csrfToken,
  method = 'POST',
): Request {
  return new Request('https://api.example.test/api/v1/admin/example', {
    method,
    headers: {
      Origin: 'https://kwanelealeisha.github.io',
      Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
      [CSRF_TOKEN_HEADER]: csrfToken,
    },
  });
}

beforeEach(async () => {
  await clearSessions();
});

describe('CSRF middleware', () => {
  it('allows a valid session and matching CSRF token', async () => {
    const session = await createSession();
    let called = false;
    const handler = withCsrfProtection(() => {
      called = true;
      return new Response('ok');
    });

    const response = await handler(buildContext(protectedPost(session)));

    expect(response.status).toBe(200);
    expect(called).toBe(true);
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE'])(
    'protects %s requests',
    async (method) => {
      const session = await createSession();
      await expect(
        enforceCsrfProtection(buildContext(protectedPost(session, '', method))),
      ).rejects.toMatchObject({ status: 403 });
    },
  );

  it('rejects missing, malformed, and incorrect CSRF tokens', async () => {
    const session = await createSession();
    const missing = new Request(
      'https://api.example.test/api/v1/admin/example',
      {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          Cookie: `${SESSION_COOKIE_NAME}=${session.sessionToken}`,
        },
      },
    );

    await expect(enforceCsrfProtection(buildContext(missing))).rejects.toMatchObject({
      status: 403,
    });
    await expect(
      enforceCsrfProtection(buildContext(protectedPost(session, 'malformed'))),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      enforceCsrfProtection(
        buildContext(protectedPost(session, `${'A'.repeat(42)}B`)),
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('rejects missing, expired, and revoked sessions before CSRF validation', async () => {
    const missing = new Request(
      'https://api.example.test/api/v1/admin/example',
      {
        method: 'POST',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          [CSRF_TOKEN_HEADER]: generateSecureToken(32),
        },
      },
    );
    await expect(enforceCsrfProtection(buildContext(missing))).rejects.toMatchObject({
      status: 401,
    });

    const expired = await createSession('2020-01-01T00:00:00.000Z');
    await expect(
      enforceCsrfProtection(buildContext(protectedPost(expired))),
    ).rejects.toMatchObject({ status: 401 });

    const revoked = await createSession(
      new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      '2026-12-27T10:05:00.000Z',
    );
    await expect(
      enforceCsrfProtection(buildContext(protectedPost(revoked))),
    ).rejects.toMatchObject({ status: 401 });
  });

  it('does not require CSRF tokens for GET requests or public health access', async () => {
    const getRequest = new Request(
      'https://api.example.test/api/v1/admin/example',
      {
        method: 'GET',
        headers: { Origin: 'https://kwanelealeisha.github.io' },
      },
    );
    await expect(enforceCsrfProtection(buildContext(getRequest))).resolves.toBeNull();

    const health = await fetchWorker(
      'https://api.example.test/api/v1/health',
      authEnv,
    );
    expect(health.status).toBe(200);
  });

  it('returns a generic failure without exposing token values', async () => {
    const session = await createSession();
    const request = protectedPost(session, 'wrong-token');

    try {
      await enforceCsrfProtection(buildContext(request));
      throw new Error('Expected CSRF enforcement to reject the request.');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      expect(message).toBe('CSRF validation failed.');
      expect(message).not.toContain(session.csrfToken);
      expect(message).not.toContain(session.sessionToken);
    }
  });
});
