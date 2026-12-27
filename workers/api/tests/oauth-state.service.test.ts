import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cleanupExpiredOAuthStates,
  consumeOAuthState,
  createOAuthState,
  hashOAuthState,
} from '../src/services/oauth-state.service';
import type { OAuthStateRow } from '../src/types/database';

const fixedTime = new Date('2026-12-27T10:00:00.000Z');

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM oauth_states').run();
});

describe('oauth state service', () => {
  it('generates distinct URL-safe cryptographic states', async () => {
    const first = await createOAuthState(env, fixedTime);
    const second = await createOAuthState(env, fixedTime);

    expect(first.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(second.state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(first.state).not.toBe(second.state);
  });

  it('stores only the SHA-256 hash with the expected lifetime', async () => {
    const created = await createOAuthState(env, fixedTime);
    const row = await env.DB
      .prepare('SELECT * FROM oauth_states')
      .first<OAuthStateRow>();

    expect(row).toEqual({
      state_hash: await hashOAuthState(created.state),
      created_at: '2026-12-27T10:00:00.000Z',
      expires_at: '2026-12-27T10:10:00.000Z',
      used_at: null,
    });
    expect(row?.state_hash).not.toBe(created.state);
    expect(created.createdAt).toBe(row?.created_at);
    expect(created.expiresAt).toBe(row?.expires_at);
  });

  it('consumes a valid state once and rejects replay', async () => {
    const created = await createOAuthState(env, fixedTime);

    await expect(
      consumeOAuthState(env, created.state, new Date('2026-12-27T10:05:00.000Z')),
    ).resolves.toBe(true);
    await expect(
      consumeOAuthState(env, created.state, new Date('2026-12-27T10:05:01.000Z')),
    ).resolves.toBe(false);
  });

  it('rejects unknown, expired, empty, and malformed states', async () => {
    const created = await createOAuthState(env, fixedTime);

    await expect(consumeOAuthState(env, 'A'.repeat(43), fixedTime)).resolves.toBe(false);
    await expect(
      consumeOAuthState(env, created.state, new Date('2026-12-27T10:10:00.000Z')),
    ).resolves.toBe(false);
    await expect(consumeOAuthState(env, '', fixedTime)).resolves.toBe(false);
    await expect(consumeOAuthState(env, 'not-a-state', fixedTime)).resolves.toBe(false);
    await expect(consumeOAuthState(env, `${created.state} `, fixedTime)).resolves.toBe(false);
  });

  it('allows only one of simultaneous consumption attempts to succeed', async () => {
    const created = await createOAuthState(env, fixedTime);
    const results = await Promise.all(
      Array.from({ length: 2 }, () =>
        consumeOAuthState(env, created.state, new Date('2026-12-27T10:05:00.000Z')),
      ),
    );

    expect(results.filter(Boolean)).toHaveLength(1);
  });

  it('cleans up expired states while preserving valid states', async () => {
    await createOAuthState(env, fixedTime);
    await createOAuthState(env, new Date('2026-12-27T10:05:00.000Z'));

    await expect(
      cleanupExpiredOAuthStates(env, new Date('2026-12-27T10:06:00.000Z')),
    ).resolves.toBe(0);
    await expect(
      cleanupExpiredOAuthStates(env, new Date('2026-12-27T10:11:00.000Z')),
    ).resolves.toBe(1);
  });
});
