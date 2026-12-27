import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse } from '../src/types/api';
import { fetchWorker } from './helpers/worker';

describe('Router error handling', () => {
  it('returns consistent 404 JSON response for unknown routes', async () => {
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/does-not-exist'),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.headers.get('X-Request-Id')).toBeTruthy();

    const body = await response.json<ApiErrorResponse>();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(body.meta.requestId).toBe(response.headers.get('X-Request-Id'));
  });

  it('returns 405 with Allow header for unsupported methods on known routes', async () => {
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        method: 'POST',
      }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get('Allow')).toBe('GET, OPTIONS');

    const body = await response.json<ApiErrorResponse>();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
    expect(body.meta.requestId).toBe(response.headers.get('X-Request-Id'));
  });
});
