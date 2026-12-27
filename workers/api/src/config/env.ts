
import { DEFAULT_API_VERSION } from './constants';
import type { AppEnvironment, Env } from '../types/env';

export interface RuntimeConfig {
  readonly environment: AppEnvironment;
  readonly apiVersion: string;
  readonly allowedOrigins: readonly string[];
}

export interface AuthConfig {
  readonly githubClientId: string;
  readonly githubClientSecret: string;
  readonly githubOAuthCallbackUrl: string;
  readonly sessionSecret: string;
  readonly adminGithubUserIds: readonly string[];
}

function normalizeExactOrigin(
  rawOrigin: string,
  environment: AppEnvironment,
): string | null {
  const trimmed = rawOrigin.trim();

  // Never allow empty strings or wildcards in the exact-origin allowlist.
  if (trimmed.length === 0 || trimmed.includes('*')) {
    return null;
  }

  let parsed: URL;

  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  const allowedProtocol =
    environment === 'production'
      ? parsed.protocol === 'https:'
      : parsed.protocol === 'https:' || parsed.protocol === 'http:';

  if (!allowedProtocol) {
    return null;
  }

  // Require an exact origin with no path, query string, hash, or trailing slash.
  if (parsed.origin !== trimmed) {
    return null;
  }

  return parsed.origin;
}

export function parseEnvironment(value: string | undefined): AppEnvironment {
  switch (value) {
    case 'production':
      return 'production';
    case 'test':
      return 'test';
    case 'development':
      return 'development';
    default:
      throw new Error(
        'ENVIRONMENT must be one of: development, test, production.',
      );
  }
}

export function parseAllowedOrigins(env: Env): readonly string[] {
  const environment = parseEnvironment(env.ENVIRONMENT);

  const candidates =
    environment === 'production'
      ? [env.FRONTEND_ORIGIN]
      : [
          env.FRONTEND_ORIGIN,
          ...(env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : []),
        ];

  const uniqueOrigins = new Set<string>();

  for (const candidate of candidates) {
    const normalized = normalizeExactOrigin(candidate, environment);

    if (normalized !== null) {
      uniqueOrigins.add(normalized);
    }
  }

  if (environment === 'production' && uniqueOrigins.size !== 1) {
    throw new Error(
      'FRONTEND_ORIGIN must be an exact HTTPS origin in production.',
    );
  }

  return [...uniqueOrigins];
}

export function isOriginAllowed(
  origin: string,
  allowedOrigins: readonly string[],
): boolean {
  if (origin.length === 0 || origin.includes('*')) {
    return false;
  }

  return allowedOrigins.includes(origin);
}

/**
 * Parses the administrator allowlist.
 *
 * GitHub numeric user IDs are kept as strings to avoid
 * JavaScript number precision issues.
 */
export function parseAdminGithubUserIds(
  value: string | undefined,
): readonly string[] {
  if (!value || value.trim().length === 0) {
    throw new Error('ADMIN_GITHUB_USER_IDS is required.');
  }

  const userIds = value
    .split(',')
    .map((userId) => userId.trim());

  if (
    userIds.some((userId) => !/^[1-9]\d*$/.test(userId))
  ) {
    throw new Error(
      'ADMIN_GITHUB_USER_IDS must contain valid positive numeric GitHub user IDs.',
    );
  }

  return [...new Set(userIds)];
}

/**
 * Loads and validates authentication configuration.
 *
 * This function should be called by authentication functionality,
 * not unconditionally during ordinary API startup.
 */
export function getAuthConfig(env: Env): AuthConfig {
  const githubClientId = env.GITHUB_CLIENT_ID?.trim();
  const githubClientSecret = env.GITHUB_CLIENT_SECRET?.trim();
  const githubOAuthCallbackUrl = env.GITHUB_OAUTH_CALLBACK_URL?.trim();
  const sessionSecret = env.SESSION_SECRET?.trim();

  if (!githubClientId) {
    throw new Error('GITHUB_CLIENT_ID is required.');
  }

  if (!githubClientSecret) {
    throw new Error('GITHUB_CLIENT_SECRET is required.');
  }

  if (!githubOAuthCallbackUrl) {
    throw new Error('GITHUB_OAUTH_CALLBACK_URL is required.');
  }

  const environment = parseEnvironment(env.ENVIRONMENT);
  let callbackUrl: URL;
  try {
    callbackUrl = new URL(githubOAuthCallbackUrl);
  } catch {
    throw new Error('GITHUB_OAUTH_CALLBACK_URL must be a valid URL.');
  }

  if (
    !['http:', 'https:'].includes(callbackUrl.protocol) ||
    callbackUrl.username.length > 0 ||
    callbackUrl.password.length > 0 ||
    callbackUrl.search.length > 0 ||
    callbackUrl.hash.length > 0 ||
    callbackUrl.pathname !== '/api/v1/auth/github/callback'
  ) {
    throw new Error('GITHUB_OAUTH_CALLBACK_URL must be an exact callback URL.');
  }

  if (environment === 'production' && callbackUrl.protocol !== 'https:') {
    throw new Error('GITHUB_OAUTH_CALLBACK_URL must use HTTPS in production.');
  }

  if (!sessionSecret || sessionSecret.length < 32) {
    throw new Error(
      'SESSION_SECRET must contain at least 32 characters.',
    );
  }

  return {
    githubClientId,
    githubClientSecret,
    githubOAuthCallbackUrl: callbackUrl.toString(),
    sessionSecret,
    adminGithubUserIds: parseAdminGithubUserIds(
      env.ADMIN_GITHUB_USER_IDS,
    ),
  };
}

export function getRuntimeConfig(env: Env): RuntimeConfig {
  const trimmedVersion = env.API_VERSION.trim();

  return {
    environment: parseEnvironment(env.ENVIRONMENT),
    apiVersion:
      trimmedVersion.length > 0
        ? trimmedVersion
        : DEFAULT_API_VERSION,
    allowedOrigins: parseAllowedOrigins(env),
  };
}
