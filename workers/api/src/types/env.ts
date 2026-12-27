export interface Env {
  readonly DB: D1Database;
  readonly ENVIRONMENT: string;
  readonly API_VERSION: string;
  readonly FRONTEND_ORIGIN: string;
  readonly ALLOWED_ORIGINS?: string;
}

export type AppEnvironment = 'development' | 'production' | 'test';
