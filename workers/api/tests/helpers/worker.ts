import {
  createExecutionContext,
  waitOnExecutionContext,
} from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import worker from '../../src/index';
import type { Env } from '../../src/types/env';

export async function fetchWorker(
  input: string | Request,
  overrideEnv: Env = env,
): Promise<Response> {
  const handler = worker.fetch;
  if (handler === undefined) {
    throw new Error('Worker fetch handler is not defined.');
  }

  const request = (
    typeof input === 'string' ? new Request(input) : input
  ) as Request<unknown, IncomingRequestCfProperties>;
  const ctx = createExecutionContext();
  const response = await handler(request, overrideEnv, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}
