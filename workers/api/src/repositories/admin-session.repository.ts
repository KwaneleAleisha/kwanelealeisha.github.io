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
