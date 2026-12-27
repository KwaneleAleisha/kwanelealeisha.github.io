import { env } from 'cloudflare:workers';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from 'vitest';
import {
  GITHUB_API_USER_URL,
  GITHUB_OAUTH_TOKEN_URL,
} from '../src/config/constants';
import { hashOAuthState, createOAuthState } from '../src/services/oauth-state.service';
import type { Env } from '../src/types/env';
import type { ApiErrorResponse } from '../src/types/api';
import { fetchWorker } from './helpers/worker';

const authEnv: Env = {
  ...env,
  GITHUB_CLIENT_ID: 'github-client-id',
  GITHUB_CLIENT_SECRET: 'github-client-secret',
  GITHUB_OAUTH_CALLBACK_URL: 'https://api.example.test/api/v1/auth/github/callback',
  SESSION_SECRET: 's'.repeat(64),
  ADMIN_GITHUB_USER_IDS: '202992844,110722193',
};

type FetchFunction = typeof fetch;
type MockFetch = Mock<FetchFunction>;

async function clearAuthenticationRecords(): Promise<void> {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM oauth_states'),
    env.DB.prepare('DELETE FROM login_tickets'),
  ]);
}

async function createCallbackState(): Promise<string> {
  const { state } = await createOAuthState(authEnv);
  return state;
}

function mockGitHubSuccess(
  fetchMock: MockFetch,
  userId: number,
  login = 'approved-admin',
): void {
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    const url =
      typeof input === 'string'
        ? input
        : input instanceof URL
          ? input.toString()
          : input.url;
    if (url === GITHUB_OAUTH_TOKEN_URL) {
      return Promise.resolve(
        new Response(JSON.stringify({ access_token: 'github-access-token' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }

    if (url === GITHUB_API_USER_URL) {
      return Promise.resolve(
        new Response(JSON.stringify({ id: userId, login }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );
    }

    return Promise.resolve(new Response('not found', { status: 404 }));
  });
}

function getLoginTicket(location: string): string | null {
  return new URLSearchParams(new URL(location).hash.slice(1)).get('login_ticket');
}

beforeEach(async () => {
  await clearAuthenticationRecords();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GitHub OAuth routes', () => {
  it('constructs a secure authorization URL with the exact callback and read:user scope', async () => {
    const response = await fetchWorker(
      'https://api.example.test/api/v1/auth/github',
      authEnv,
    );

    expect(response.status).toBe(302);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');

    const location = response.headers.get('Location');
    expect(location).toBeTruthy();
    const url = new URL(location ?? '');
    expect(url.origin + url.pathname).toBe(
      'https://github.com/login/oauth/authorize',
    );
    expect(url.searchParams.get('client_id')).toBe('github-client-id');
    expect(url.searchParams.get('scope')).toBe('read:user');
    expect(url.searchParams.get('redirect_uri')).toBe(authEnv.GITHUB_OAUTH_CALLBACK_URL);
    expect(url.searchParams.get('state')).toMatch(/^[A-Za-z0-9_-]{43}$/);

    const stored = await env.DB
      .prepare('SELECT state_hash FROM oauth_states')
      .first<{ state_hash: string }>();
    expect(stored?.state_hash).toBe(
      await hashOAuthState(url.searchParams.get('state') ?? ''),
    );
  });

  it('uses the configured callback URL during token exchange', async () => {
    const state = await createCallbackState();
    const fetchMock = vi.fn<FetchFunction>();
    mockGitHubSuccess(fetchMock, 202992844);
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
      authEnv,
    );

    expect(response.status).toBe(302);
    const tokenRequest = fetchMock.mock.calls[0]?.[1];
    expect((tokenRequest?.body as URLSearchParams).get('redirect_uri')).toBe(
      authEnv.GITHUB_OAUTH_CALLBACK_URL,
    );
  });

  it.each(['202992844', '110722193'])(
    'allows the configured administrator %s and issues a short-lived ticket',
    async (userId) => {
      const fetchMock = vi.fn<FetchFunction>();
      mockGitHubSuccess(fetchMock, Number(userId));
      vi.stubGlobal('fetch', fetchMock);
      const state = await createCallbackState();

      const response = await fetchWorker(
        `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
        authEnv,
      );

      expect(response.status).toBe(302);
      const location = response.headers.get('Location');
      expect(location).toContain('https://kwanelealeisha.github.io/');
      const ticket = getLoginTicket(location ?? '');
      expect(ticket).toMatch(/^[A-Za-z0-9_-]{43}$/);
      expect(ticket).not.toBe('github-access-token');

      const stored = await env.DB
        .prepare('SELECT ticket_hash, github_user_id, github_login, used_at FROM login_tickets')
        .first<{
          ticket_hash: string;
          github_user_id: string;
          github_login: string;
          used_at: string | null;
        }>();
      expect(stored).toEqual({
        ticket_hash: await hashOAuthState(ticket ?? ''),
        github_user_id: userId,
        github_login: 'approved-admin',
        used_at: null,
      });
    },
  );

  it('rejects an unknown state before contacting GitHub', async () => {
    const fetchMock = vi.fn<FetchFunction>();
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      'https://api.example.test/api/v1/auth/github/callback?state=not-a-valid-state&code=authorization-code',
      authEnv,
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects an expired state before contacting GitHub', async () => {
    const { state } = await createOAuthState(
      authEnv,
      new Date('2020-01-01T00:00:00.000Z'),
    );
    const fetchMock = vi.fn<FetchFunction>();
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
      authEnv,
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('consumes a valid state on an access_denied callback without exchanging a code', async () => {
    const state = await createCallbackState();
    const fetchMock = vi.fn<FetchFunction>();
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&error=access_denied`,
      authEnv,
    );

    expect(response.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
    const stored = await env.DB
      .prepare('SELECT used_at FROM oauth_states')
      .first<{ used_at: string | null }>();
    expect(stored?.used_at).toBeTruthy();
  });

  it.each(['missing', 'empty'])(
    'consumes a valid state when the authorization code is %s',
    async (codeState) => {
      const state = await createCallbackState();
      const fetchMock = vi.fn<FetchFunction>();
      vi.stubGlobal('fetch', fetchMock);
      const codeQuery = codeState === 'missing' ? '' : '&code=';

      const response = await fetchWorker(
        `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}${codeQuery}`,
        authEnv,
      );

      expect(response.status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
      const stored = await env.DB
        .prepare('SELECT used_at FROM oauth_states')
        .first<{ used_at: string | null }>();
      expect(stored?.used_at).toBeTruthy();
    },
  );

  it('rejects a replay after the state was consumed by an error callback', async () => {
    const state = await createCallbackState();
    const fetchMock = vi.fn<FetchFunction>();
    mockGitHubSuccess(fetchMock, 202992844);
    vi.stubGlobal('fetch', fetchMock);
    const errorResponse = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&error=access_denied`,
      authEnv,
    );
    const replayResponse = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
      authEnv,
    );

    expect(errorResponse.status).toBe(403);
    expect(replayResponse.status).toBe(403);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a replayed state before contacting GitHub again', async () => {
    const fetchMock = vi.fn<FetchFunction>();
    mockGitHubSuccess(fetchMock, 202992844);
    vi.stubGlobal('fetch', fetchMock);
    const state = await createCallbackState();
    const callbackUrl =
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`;

    await expect(fetchWorker(callbackUrl, authEnv)).resolves.toMatchObject({
      status: 302,
    });
    const replay = await fetchWorker(callbackUrl, authEnv);

    expect(replay.status).toBe(403);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns a safe error when GitHub token exchange fails', async () => {
    const state = await createCallbackState();
    const fetchMock = vi.fn<FetchFunction>().mockResolvedValue(
      new Response(JSON.stringify({ error: 'bad_verification_code' }), {
        status: 400,
      }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
      authEnv,
    );
    const body = await response.json<ApiErrorResponse>();

    expect(response.status).toBe(503);
    expect(body.error.message).toBe(
      'GitHub authentication is temporarily unavailable.',
    );
    expect(JSON.stringify(body)).not.toContain('bad_verification_code');
  });

  it('returns a safe error when GitHub identity lookup fails', async () => {
    const state = await createCallbackState();
    const fetchMock = vi.fn<FetchFunction>();
    fetchMock
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'github-access-token' }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(new Response('GitHub unavailable', { status: 503 }));
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
      authEnv,
    );

    expect(response.status).toBe(503);
    expect((await response.text())).not.toContain('GitHub unavailable');
  });

  it('rejects malformed GitHub token and identity responses safely', async () => {
    const malformedTokenState = await createCallbackState();
    const malformedTokenFetch = vi.fn<FetchFunction>().mockResolvedValue(
      new Response(JSON.stringify({ access_token: 123 }), { status: 200 }),
    );
    vi.stubGlobal('fetch', malformedTokenFetch);
    const malformedTokenResponse = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(malformedTokenState)}&code=authorization-code`,
      authEnv,
    );
    expect(malformedTokenResponse.status).toBe(503);

    const malformedIdentityState = await createCallbackState();
    const malformedIdentityFetch = vi.fn<FetchFunction>();
    malformedIdentityFetch
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ access_token: 'github-access-token' }), {
          status: 200,
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ id: '202992844' }), { status: 200 }),
      );
    vi.stubGlobal('fetch', malformedIdentityFetch);
    const malformedIdentityResponse = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(malformedIdentityState)}&code=authorization-code`,
      authEnv,
    );
    expect(malformedIdentityResponse.status).toBe(503);
  });

  it('rejects an unauthorized GitHub ID without creating a login ticket', async () => {
    const fetchMock = vi.fn<FetchFunction>();
    mockGitHubSuccess(fetchMock, 999999999, 'untrusted-user');
    vi.stubGlobal('fetch', fetchMock);
    const state = await createCallbackState();

    const response = await fetchWorker(
      `https://api.example.test/api/v1/auth/github/callback?state=${encodeURIComponent(state)}&code=authorization-code`,
      authEnv,
    );

    expect(response.status).toBe(403);
    const tickets = await env.DB
      .prepare('SELECT COUNT(*) AS count FROM login_tickets')
      .first<{ count: number }>();
    expect(tickets?.count).toBe(0);
  });

  it('rejects missing callback parameters without contacting GitHub', async () => {
    const fetchMock = vi.fn<FetchFunction>();
    vi.stubGlobal('fetch', fetchMock);

    const response = await fetchWorker(
      'https://api.example.test/api/v1/auth/github/callback',
      authEnv,
    );

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
