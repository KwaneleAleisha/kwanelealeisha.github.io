import {
  consumeLoginTicket as consumeLoginTicketRecord,
  insertLoginTicket,
} from '../repositories/login-ticket.repository';
import type { LoginTicketRow } from '../types/database';
import type { Env } from '../types/env';
import { generateSecureToken, sha256Hex } from '../utils/crypto';

const LOGIN_TICKET_BYTES = 32;
const LOGIN_TICKET_LIFETIME_MS = 5 * 60 * 1000;
const LOGIN_TICKET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export interface LoginTicketCreation {
  readonly ticket: string;
  readonly expiresAt: string;
}

export async function createLoginTicket(
  env: Env,
  githubUserId: string,
  githubLogin: string,
  currentTime = new Date(),
): Promise<LoginTicketCreation> {
  const createdAt = currentTime.toISOString();
  const expiresAt = new Date(
    currentTime.getTime() + LOGIN_TICKET_LIFETIME_MS,
  ).toISOString();
  const ticket = generateSecureToken(LOGIN_TICKET_BYTES);
  const ticketHash = await sha256Hex(ticket);

  await insertLoginTicket(env.DB, {
    ticket_hash: ticketHash,
    github_user_id: githubUserId,
    github_login: githubLogin,
    created_at: createdAt,
    expires_at: expiresAt,
    used_at: null,
  });

  return { ticket, expiresAt };
}

export async function consumeLoginTicket(
  env: Env,
  ticket: string,
  currentTime = new Date(),
): Promise<LoginTicketRow | null> {
  if (!LOGIN_TICKET_PATTERN.test(ticket)) {
    return null;
  }

  const now = currentTime.toISOString();
  const ticketHash = await sha256Hex(ticket);
  return consumeLoginTicketRecord(env.DB, ticketHash, now, now);
}
