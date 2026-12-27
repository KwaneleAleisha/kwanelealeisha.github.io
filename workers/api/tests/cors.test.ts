import { env } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';
import type { ApiErrorResponse } from '../src/types/api';
import type { Env } from '../src/types/env';
import { fetchWorker } from './helpers/worker';

describe('CORS handling', () => {
  it('allows exact configured origin with credentials and never uses wildcard', async () => {
    const allowedOrigin = 'https://kwanelealeisha.github.io';
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        headers: { Origin: allowedOrigin },
      }),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      allowedOrigin,
    );
    expect(response.headers.get('Access-Control-Allow-Origin')).not.toBe('*');
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBe(
      'true',
    );
    expect(response.headers.get('Access-Control-Expose-Headers')).toContain(
      'X-Request-Id',
    );
    expect(response.headers.get('Vary')).toContain('Origin');
  });

  it('rejects unexpected and lookalike origins without CORS allow headers', async () => {
    const rejectedOrigins = [
      'https://evil.example',
      'https://kwanelealeisha.github.io.evil.example',
      'https://kwanelealeisha.github.io/',
      'https://kwanelealeisha.github.io/portfolio',
      '*',
    ];

    for (const origin of rejectedOrigins) {
      const response = await fetchWorker(
        new Request('https://api.example.test/api/v1/health', {
          headers: { Origin: origin },
        }),
      );

      expect(response.status).toBe(403);
      expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
      expect(
        response.headers.get('Access-Control-Allow-Credentials'),
      ).toBeNull();

      const body = await response.json<ApiErrorResponse>();
      expect(body.success).toBe(false);
      expect(body.error.code).toBe('CORS_ORIGIN_REJECTED');
      expect(body.meta.requestId).toBe(response.headers.get('X-Request-Id'));
    }
  });

  it('rejects HTTP origins when running in production environment', async () => {
    const prodEnv: Env = {
      ...env,
      ENVIRONMENT: 'production',
      FRONTEND_ORIGIN: 'https://kwanelealeisha.github.io',
      ALLOWED_ORIGINS: 'http://localhost:5173',
    };

    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        headers: { Origin: 'http://localhost:5173' },
      }),
      prodEnv,
    );

    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('handles valid OPTIONS preflight requests with 204', async () => {
    const allowedOrigin = 'https://kwanelealeisha.github.io';
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        method: 'OPTIONS',
        headers: {
          Origin: allowedOrigin,
          'Access-Control-Request-Method': 'GET',
          'Access-Control-Request-Headers': 'Content-Type, X-CSRF-Token',
        },
      }),
    );

    expect(response.status).toBe(204);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(
      allowedOrigin,
    );
    expect(response.headers.get('Access-Control-Allow-Credentials')).toBe(
      'true',
    );
    expect(response.headers.get('Access-Control-Allow-Methods')).toContain(
      'GET',
    );
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain(
      'X-CSRF-Token',
    );
    expect(response.headers.get('Access-Control-Max-Age')).toBe('600');
    expect(response.headers.get('Vary')).toContain('Origin');
  });

  it('rejects OPTIONS preflight from disallowed origins', async () => {
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://untrusted.example',
          'Access-Control-Request-Method': 'GET',
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const body = await response.json<ApiErrorResponse>();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('CORS_ORIGIN_REJECTED');
  });

  it('rejects OPTIONS preflight with disallowed headers', async () => {
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          'Access-Control-Request-Method': 'POST',
          'Access-Control-Request-Headers': 'X-Disallowed-Header',
        },
      }),
    );

    expect(response.status).toBe(403);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const body = await response.json<ApiErrorResponse>();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('FORBIDDEN');
  });

  it('rejects OPTIONS preflight with disallowed HTTP methods', async () => {
    const response = await fetchWorker(
      new Request('https://api.example.test/api/v1/health', {
        method: 'OPTIONS',
        headers: {
          Origin: 'https://kwanelealeisha.github.io',
          'Access-Control-Request-Method': 'TRACE',
        },
      }),
    );

    expect(response.status).toBe(405);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const body = await response.json<ApiErrorResponse>();
    expect(body.success).toBe(false);
    expect(body.error.code).toBe('METHOD_NOT_ALLOWED');
  });
});
