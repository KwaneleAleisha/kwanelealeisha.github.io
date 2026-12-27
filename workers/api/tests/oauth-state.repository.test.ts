import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  consumeOAuthState,
  deleteExpiredOAuthStates,
  insertOAuthState,
} from '../src/repositories/oauth-state.repository';
import type { OAuthStateRow } from '../src/types/database';

const validRow: OAuthStateRow = {
  state_hash: 'hash-valid',
  created_at: '2026-12-27T10:00:00.000Z',
  expires_at: '2026-12-27T10:10:00.000Z',
  used_at: null,
};

beforeEach(async () => {
  await env.DB.prepare('DELETE FROM oauth_states').run();
});

describe('oauth state repository', () => {
  it('persists an unused state row', async () => {
    await insertOAuthState(env.DB, validRow);

    const row = await env.DB
      .prepare('SELECT * FROM oauth_states WHERE state_hash = ?')
      .bind(validRow.state_hash)
      .first<OAuthStateRow>();

    expect(row).toEqual(validRow);
  });

  it('atomically consumes a valid state and rejects replay', async () => {
    await insertOAuthState(env.DB, validRow);

    const first = await consumeOAuthState(
      env.DB,
      validRow.state_hash,
      '2026-12-27T10:05:00.000Z',
      '2026-12-27T10:05:00.000Z',
    );
    const replay = await consumeOAuthState(
      env.DB,
      validRow.state_hash,
      '2026-12-27T10:06:00.000Z',
      '2026-12-27T10:06:00.000Z',
    );

    const row = await env.DB
      .prepare('SELECT used_at FROM oauth_states WHERE state_hash = ?')
      .bind(validRow.state_hash)
      .first<{ used_at: string | null }>();

    expect(first).toBe(true);
    expect(row?.used_at).toBe('2026-12-27T10:05:00.000Z');
    expect(replay).toBe(false);
  });

  it('rejects expired and unknown states', async () => {
    await insertOAuthState(env.DB, validRow);

    await expect(
      consumeOAuthState(
        env.DB,
        validRow.state_hash,
        '2026-12-27T10:11:00.000Z',
        '2026-12-27T10:11:00.000Z',
      ),
    ).resolves.toBe(false);
    await expect(
      consumeOAuthState(
        env.DB,
        'hash-unknown',
        '2026-12-27T10:05:00.000Z',
        '2026-12-27T10:05:00.000Z',
      ),
    ).resolves.toBe(false);
  });

  it('deletes only expired rows', async () => {
    await insertOAuthState(env.DB, validRow);
    await insertOAuthState(env.DB, {
      ...validRow,
      state_hash: 'hash-future',
      expires_at: '2026-12-27T11:00:00.000Z',
    });

    await expect(
      deleteExpiredOAuthStates(env.DB, '2026-12-27T10:10:00.000Z'),
    ).resolves.toBe(1);
    const remaining = await env.DB
      .prepare('SELECT state_hash FROM oauth_states')
      .all<{ state_hash: string }>();
    expect(remaining.results).toEqual([{ state_hash: 'hash-future' }]);
  });
});
