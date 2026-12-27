import type { OAuthStateRow } from '../types/database';

export async function insertOAuthState(
  db: D1Database,
  row: OAuthStateRow,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO oauth_states
       (state_hash, created_at, expires_at, used_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(row.state_hash, row.created_at, row.expires_at, row.used_at)
    .run();
}

export async function consumeOAuthState(
  db: D1Database,
  stateHash: string,
  consumedAt: string,
  now: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE oauth_states
       SET used_at = ?
       WHERE state_hash = ?
         AND used_at IS NULL
         AND expires_at > ?`,
    )
    .bind(consumedAt, stateHash, now)
    .run();
  return result.meta.changes === 1;
}

export async function deleteExpiredOAuthStates(
  db: D1Database,
  now: string,
): Promise<number> {
  const result = await db
    .prepare('DELETE FROM oauth_states WHERE expires_at <= ?')
    .bind(now)
    .run();
  return result.meta.changes;
}
