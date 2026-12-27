import { REQUEST_ID_HEADER } from '../config/constants';

const SAFE_REQUEST_ID_PATTERN = /^[A-Za-z0-9._-]{8,64}$/;

export function generateId(): string {
  return crypto.randomUUID();
}

export function resolveRequestId(request: Request): string {
  const incoming = request.headers.get(REQUEST_ID_HEADER)?.trim();

  if (incoming !== undefined && SAFE_REQUEST_ID_PATTERN.test(incoming)) {
    return incoming;
  }

  return generateId();
}
