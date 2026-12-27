import {
  consumeOAuthState as consumeOAuthStateRecord,
  deleteExpiredOAuthStates,
  insertOAuthState,
} from '../repositories/oauth-state.repository';
import type { Env } from '../types/env';
import { generateSecureToken, sha256Hex } from '../utils/crypto';

const OAUTH_STATE_BYTES = 32;
const OAUTH_STATE_LIFETIME_MS = 10 * 60 * 1000;
const OAUTH_STATE_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface OAuthStateCreation {
  readonly state: string;
  readonly createdAt: string;
  readonly expiresAt: string;
}

function asDate(value: Date | undefined): Date {
  return value ?? new Date();
}

export async function hashOAuthState(state: string): Promise<string> {
  return sha256Hex(state);
}

export async function createOAuthState(
  env: Env,
  currentTime?: Date,
): Promise<OAuthStateCreation> {
  const createdAtDate = asDate(currentTime);
  const createdAt = createdAtDate.toISOString();
  const expiresAt = new Date(
    createdAtDate.getTime() + OAUTH_STATE_LIFETIME_MS,
  ).toISOString();
  const state = generateSecureToken(OAUTH_STATE_BYTES);
  const stateHash = await hashOAuthState(state);

  await insertOAuthState(env.DB, {
    state_hash: stateHash,
    created_at: createdAt,
    expires_at: expiresAt,
    used_at: null,
  });

  return { state, createdAt, expiresAt };
}

export async function consumeOAuthState(
  env: Env,
  state: string,
  currentTime?: Date,
): Promise<boolean> {
  if (!OAUTH_STATE_PATTERN.test(state)) {
    return false;
  }

  const now = asDate(currentTime).toISOString();
  const stateHash = await hashOAuthState(state);
  return consumeOAuthStateRecord(
    env.DB,
    stateHash,
    now,
    now,
  );
}

export async function cleanupExpiredOAuthStates(
  env: Env,
  currentTime?: Date,
): Promise<number> {
  return deleteExpiredOAuthStates(env.DB, asDate(currentTime).toISOString());
}
