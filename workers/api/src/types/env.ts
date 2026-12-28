
export interface Env {
  readonly DB: D1Database;
  readonly MEDIA?: R2Bucket;

  readonly ENVIRONMENT: string;
  readonly API_VERSION: string;
  readonly FRONTEND_ORIGIN: string;
  readonly ALLOWED_ORIGINS?: string;

  // GitHub OAuth configuration.
  // Optional until authentication configuration is explicitly loaded.
  readonly GITHUB_CLIENT_ID?: string;
  readonly GITHUB_CLIENT_SECRET?: string;
  readonly GITHUB_OAUTH_CALLBACK_URL?: string;
  readonly SESSION_SECRET?: string;
  readonly ADMIN_GITHUB_USER_IDS?: string;
}

export type AppEnvironment = 'development' | 'production' | 'test';
