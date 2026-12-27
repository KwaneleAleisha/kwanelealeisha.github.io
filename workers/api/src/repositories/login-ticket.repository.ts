import type { LoginTicketRow } from '../types/database';

export async function insertLoginTicket(
  db: D1Database,
  row: LoginTicketRow,
): Promise<void> {
  await db
    .prepare(
      `INSERT INTO login_tickets
       (ticket_hash, github_user_id, github_login, created_at, expires_at, used_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      row.ticket_hash,
      row.github_user_id,
      row.github_login,
      row.created_at,
      row.expires_at,
      row.used_at,
    )
    .run();
}

export async function consumeLoginTicket(
  db: D1Database,
  ticketHash: string,
  consumedAt: string,
  now: string,
): Promise<LoginTicketRow | null> {
  const result = await db
    .prepare(
      `UPDATE login_tickets
       SET used_at = ?
       WHERE ticket_hash = ?
         AND used_at IS NULL
         AND expires_at > ?`,
    )
    .bind(consumedAt, ticketHash, now)
    .run();

  if (result.meta.changes !== 1) {
    return null;
  }

  return db
    .prepare(
      `SELECT ticket_hash, github_user_id, github_login,
              created_at, expires_at, used_at
       FROM login_tickets
       WHERE ticket_hash = ?`,
    )
    .bind(ticketHash)
    .first<LoginTicketRow>();
}
