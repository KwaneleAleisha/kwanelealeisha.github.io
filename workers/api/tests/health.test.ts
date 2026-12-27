import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  DatabaseHealthData,
  HealthStatusData,
} from '../src/types/api';
import { fetchWorker } from './helpers/worker';

describe('Health endpoints', () => {
  it('returns consistent API health response with security headers and request ID', async () => {
    const response = await fetchWorker('https://api.example.test/api/v1/health');

    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toContain('application/json');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('Cache-Control')).toBe('no-store');

    const headerRequestId = response.headers.get('X-Request-Id');
    expect(headerRequestId).toBeTruthy();

    const body = await response.json<ApiSuccessResponse<HealthStatusData>>();
    expect(body.success).toBe(true);
    expect(body.meta.requestId).toBe(headerRequestId);
    expect(body.data.status).toBe('ok');
    expect(body.data.environment).toBe('test');
    expect(body.data.version).toBe('v1');
    expect(Number.isNaN(Date.parse(body.data.timestamp))).toBe(false);

    // Ensure no internal or credential fields are exposed.
    const keys = Object.keys(body.data).sort();
    expect(keys).toEqual(['environment', 'status', 'timestamp', 'version']);
  });

  it('reuses a safe caller-supplied X-Request-Id header', async () => {
    const requestId = 'req-valid_12345.abc';
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        headers: { 'X-Request-Id': requestId },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('X-Request-Id')).toBe(requestId);
    const body = await response.json<ApiSuccessResponse<HealthStatusData>>();
    expect(body.meta.requestId).toBe(requestId);
  });

  it('replaces an unsafe caller-supplied X-Request-Id header', async () => {
    const unsafeRequestId = 'bad id with spaces and <script>';
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        headers: { 'X-Request-Id': unsafeRequestId },
      }),
    );

    expect(response.status).toBe(200);
    const generated = response.headers.get('X-Request-Id');
    expect(generated).toBeTruthy();
    expect(generated).not.toBe(unsafeRequestId);
  });

  it('returns connected status from the database health endpoint', async () => {
    const response = await fetchWorker(
      'https://api.example.test/api/v1/health/database',
    );

    expect(response.status).toBe(200);
    const body = await response.json<ApiSuccessResponse<DatabaseHealthData>>();
    expect(body.success).toBe(true);
    expect(body.data.status).toBe('ok');
    expect(body.data.database).toBe('connected');
    expect(body.data.environment).toBe('test');
    expect(body.data.version).toBe('v1');
    expect(body.meta.requestId).toBe(response.headers.get('X-Request-Id'));
  });

  it('returns safe 503 error without leaking internal D1 exception details', async () => {
    const failingDb = {
      prepare: () => ({
        first: () =>
          Promise.reject(
            new Error('D1_INTERNAL_SECRET_CONNECTION_STRING_LEAK'),
          ),
      }),
    } as unknown as D1Database;

    const response = await fetchWorker(
      'https://api.example.test/api/v1/health/database',
      {
        ...env,
        DB: failingDb,
      },
    );

    expect(response.status).toBe(503);
    const body = await response.json<ApiErrorResponse>();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(body.error.message).toBe('Database connectivity check failed.');
    expect(JSON.stringify(body)).not.toContain(
      'D1_INTERNAL_SECRET_CONNECTION_STRING_LEAK',
    );
  });
});
