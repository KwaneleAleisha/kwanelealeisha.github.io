import type { Env } from './env';

export type ErrorCode =
  | 'BAD_REQUEST'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'METHOD_NOT_ALLOWED'
  | 'CONFLICT'
  | 'PAYLOAD_TOO_LARGE'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'VALIDATION_ERROR'
  | 'TOO_MANY_REQUESTS'
  | 'CORS_ORIGIN_REJECTED'
  | 'SERVICE_UNAVAILABLE'
  | 'INTERNAL_ERROR';

export interface ApiMeta {
  readonly requestId: string;
}

export interface ApiErrorDetail {
  readonly field?: string;
  readonly message: string;
}

export interface ApiSuccessResponse<T> {
  readonly success: true;
  readonly data: T;
  readonly meta: ApiMeta;
}

export interface ApiErrorBody {
  readonly code: ErrorCode;
  readonly message: string;
  readonly details?: readonly ApiErrorDetail[];
}

export interface ApiErrorResponse {
  readonly success: false;
  readonly error: ApiErrorBody;
  readonly meta: ApiMeta;
}

export interface HealthStatusData {
  readonly status: 'ok';
  readonly environment: string;
  readonly version: string;
  readonly timestamp: string;
}

export interface DatabaseHealthData {
  readonly status: 'ok';
  readonly database: 'connected';
  readonly environment: string;
  readonly version: string;
  readonly timestamp: string;
}

export interface RequestContext {
  readonly request: Request;
  readonly env: Env;
  readonly ctx: ExecutionContext;
  readonly url: URL;
  readonly params: Readonly<Record<string, string>>;
  readonly requestId: string;
  readonly origin: string | null;
  readonly allowedOrigin: string | null;
}
