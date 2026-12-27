import { resolveRequestId } from '../utils/ids';

export function getOrCreateRequestId(request: Request): string {
  return resolveRequestId(request);
}
