import {
  getAuthConfig,
  getRuntimeConfig,
} from '../config/env';
import {
  GITHUB_API_USER_URL,
  GITHUB_OAUTH_AUTHORIZE_URL,
  GITHUB_OAUTH_SCOPE,
  GITHUB_OAUTH_TOKEN_URL,
} from '../config/constants';
import { createLoginTicket } from './login-ticket.service';
import { consumeOAuthState, createOAuthState } from './oauth-state.service';
import type { Env } from '../types/env';
import { HttpError } from '../utils/http-error';

interface GitHubTokenResponse {
  readonly access_token?: unknown;
}

interface GitHubUserResponse {
  readonly id?: unknown;
  readonly login?: unknown;
}

export interface GitHubAuthorizationStart {
  readonly authorizationUrl: string;
}

export interface GitHubCallbackResult {
  readonly loginTicket: string;
  readonly expiresAt: string;
}

type FetchFunction = typeof fetch;

function authenticationFailure(): HttpError {
  return HttpError.forbidden('GitHub authentication could not be verified.');
}

function externalServiceFailure(cause: unknown): HttpError {
  return HttpError.serviceUnavailable(
    'GitHub authentication is temporarily unavailable.',
    cause,
  );
}

function parseJsonObject(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function parseTokenResponse(value: unknown): string | null {
  const object = parseJsonObject(value) as GitHubTokenResponse | null;
  if (object === null || typeof object.access_token !== 'string') {
    return null;
  }

  const token = object.access_token.trim();
  return token.length > 0 ? token : null;
}

function parseGitHubUser(value: unknown): {
  readonly id: string;
  readonly login: string;
} | null {
  const object = parseJsonObject(value) as GitHubUserResponse | null;
  if (
    object === null ||
    typeof object.id !== 'number' ||
    !Number.isSafeInteger(object.id) ||
    object.id < 1 ||
    typeof object.login !== 'string'
  ) {
    return null;
  }

  const login = object.login.trim();
  return login.length > 0
    ? { id: String(object.id), login }
    : null;
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export function buildGitHubAuthorizationUrl(
  clientId: string,
  state: string,
  callbackUrl: string,
): string {
  const url = new URL(GITHUB_OAUTH_AUTHORIZE_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', callbackUrl);
  url.searchParams.set('scope', GITHUB_OAUTH_SCOPE);
  url.searchParams.set('state', state);
  return url.toString();
}

export async function startGitHubAuthorization(
  env: Env,
): Promise<GitHubAuthorizationStart> {
  const { githubClientId, githubOAuthCallbackUrl } = getAuthConfig(env);
  const { state } = await createOAuthState(env);
  return {
    authorizationUrl: buildGitHubAuthorizationUrl(
      githubClientId,
      state,
      githubOAuthCallbackUrl,
    ),
  };
}

async function exchangeAuthorizationCode(
  env: Env,
  code: string,
  fetchImpl: FetchFunction,
): Promise<string> {
  const { githubClientId, githubClientSecret, githubOAuthCallbackUrl } =
    getAuthConfig(env);
  const body = new URLSearchParams({
    client_id: githubClientId,
    client_secret: githubClientSecret,
    code,
    redirect_uri: githubOAuthCallbackUrl,
  });

  let response: Response;
  try {
    response = await fetchImpl(GITHUB_OAUTH_TOKEN_URL, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
    });
  } catch (error) {
    throw externalServiceFailure(error);
  }

  if (!response.ok) {
    throw externalServiceFailure(new Error('GitHub token exchange failed.'));
  }

  const token = parseTokenResponse(await readJson(response));
  if (token === null) {
    throw externalServiceFailure(new Error('GitHub token response was invalid.'));
  }

  return token;
}

async function retrieveGitHubUser(
  accessToken: string,
  fetchImpl: FetchFunction,
): Promise<{ readonly id: string; readonly login: string }> {
  let response: Response;
  try {
    response = await fetchImpl(GITHUB_API_USER_URL, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'kwanele-portfolio-api',
      },
    });
  } catch (error) {
    throw externalServiceFailure(error);
  }

  if (!response.ok) {
    throw externalServiceFailure(new Error('GitHub identity lookup failed.'));
  }

  const user = parseGitHubUser(await readJson(response));
  if (user === null) {
    throw externalServiceFailure(new Error('GitHub identity response was invalid.'));
  }

  return user;
}

export async function completeGitHubAuthorization(
  env: Env,
  state: string,
  code: string,
  fetchImpl: FetchFunction = fetch,
  callbackError: string | null = null,
): Promise<GitHubCallbackResult> {
  if (state.length === 0) {
    throw HttpError.badRequest('Invalid GitHub authentication callback.');
  }

  const stateConsumed = await consumeOAuthState(env, state);
  if (!stateConsumed) {
    throw authenticationFailure();
  }

  if (callbackError !== null || code.length === 0) {
    throw authenticationFailure();
  }

  const accessToken = await exchangeAuthorizationCode(env, code, fetchImpl);
  const githubUser = await retrieveGitHubUser(accessToken, fetchImpl);
  const { adminGithubUserIds } = getAuthConfig(env);

  if (!adminGithubUserIds.includes(githubUser.id)) {
    throw authenticationFailure();
  }

  const loginTicket = await createLoginTicket(
    env,
    githubUser.id,
    githubUser.login,
  );

  return {
    loginTicket: loginTicket.ticket,
    expiresAt: loginTicket.expiresAt,
  };
}

export function buildFrontendLoginTicketRedirect(
  env: Env,
  loginTicket: string,
): string {
  const { allowedOrigins } = getRuntimeConfig(env);
  const frontendOrigin = env.FRONTEND_ORIGIN.trim();
  if (!allowedOrigins.includes(frontendOrigin)) {
    throw new Error('A valid frontend origin is required for authentication.');
  }

  const url = new URL(frontendOrigin);
  url.hash = new URLSearchParams({ login_ticket: loginTicket }).toString();
  return url.toString();
}
