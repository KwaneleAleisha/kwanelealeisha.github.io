import { DEFAULT_API_VERSION } from './constants';
import type { AppEnvironment, Env } from '../types/env';

export interface RuntimeConfig {
  readonly environment: AppEnvironment;
  readonly apiVersion: string;
  readonly allowedOrigins: readonly string[];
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
    default:
      return 'development';
  }
}

export function parseAllowedOrigins(env: Env): readonly string[] {
  const environment = parseEnvironment(env.ENVIRONMENT);
  const candidates = [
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

export function getRuntimeConfig(env: Env): RuntimeConfig {
  const trimmedVersion = env.API_VERSION.trim();

  return {
    environment: parseEnvironment(env.ENVIRONMENT),
    apiVersion: trimmedVersion.length > 0 ? trimmedVersion : DEFAULT_API_VERSION,
    allowedOrigins: parseAllowedOrigins(env),
  };
}
