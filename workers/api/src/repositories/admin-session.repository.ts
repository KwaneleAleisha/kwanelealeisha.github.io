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
