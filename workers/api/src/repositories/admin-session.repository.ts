import type { AdminSessionRow } from '../types/database';

export async function insertAdminSession(
  db: D1Database,
  row: AdminSessionRow,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_sessions
       (id, github_user_id, github_login, csrf_token_hash, created_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.id,
      row.github_user_id,
      row.github_login,
      row.csrf_token_hash,
      row.created_at,
      row.expires_at,
      row.revoked_at,
    )
    .run();
}

export async function findActiveAdminSession(
  db: D1Database,
  sessionHash: string,
  now: string,
): Promise<AdminSessionRow | null> {
  return db
    .prepare(
      `SELECT id, github_user_id, github_login, csrf_token_hash,
              created_at, expires_at, revoked_at
       FROM admin_sessions
       WHERE id = ?
         AND revoked_at IS NULL
         AND expires_at > ?
       LIMIT 1`,
    )
    .bind(sessionHash, now)
    .first<AdminSessionRow>();
}

export async function revokeAdminSession(
  db: D1Database,
  sessionHash: string,
  revokedAt: string,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE admin_sessions
       SET revoked_at = ?
       WHERE id = ?
         AND revoked_at IS NULL`,
    )
    .bind(revokedAt, sessionHash)
    .run();
  return result.meta.changes === 1;
}

export async function insertAdminSessionCsrfToken(
  db: D1Database,
  sessionId: string,
  tokenHash: string,
  createdAt: string,
  expiresAt: string,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO admin_session_csrf_tokens
       (session_id, token_hash, created_at, expires_at)
       VALUES (?, ?, ?, ?)`,
    )
    .bind(sessionId, tokenHash, createdAt, expiresAt)
    .run();
}

export async function deleteExpiredAdminSessionCsrfTokens(
  db: D1Database,
  now: string,
): Promise<void> {
  await db
    .prepare(
      `DELETE FROM admin_session_csrf_tokens
       WHERE expires_at <= ?`,
    )
    .bind(now)
    .run();
}

export async function listAdminSessionCsrfTokenHashes(
  db: D1Database,
  sessionId: string,
): Promise<readonly string[]> {
  const result = await db
    .prepare(
      `SELECT token_hash
       FROM admin_session_csrf_tokens
       WHERE session_id = ?`,
    )
    .bind(sessionId)
    .all<{ token_hash: string }>();

  return result.results.map((row) => row.token_hash);
}
