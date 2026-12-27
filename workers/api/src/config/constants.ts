export const API_BASE_PATH = '/api/v1';

export const DEFAULT_API_VERSION = 'v1';

export const REQUEST_ID_HEADER = 'X-Request-Id';

export const CSRF_TOKEN_HEADER = 'X-CSRF-Token';

// Application-level media limits from docs/backend/DATABASE-DESIGN.md.
// Enforced in application logic rather than database constraints alone.
export const MAX_PROJECT_IMAGES = 7;
export const MAX_PROJECT_VIDEOS = 2;

export const DEFAULT_PROJECTS_PAGE_LIMIT = 12;
export const MAX_PROJECTS_PAGE_LIMIT = 50;

export const ALLOWED_CORS_METHODS = [
  'GET',
  'POST',
  'PATCH',
  'DELETE',
  'OPTIONS',
] as const;

export const ALLOWED_CORS_HEADERS = [
  'Content-Type',
  CSRF_TOKEN_HEADER,
  REQUEST_ID_HEADER,
] as const;

export const EXPOSED_CORS_HEADERS = [REQUEST_ID_HEADER] as const;

export const CORS_MAX_AGE_SECONDS = 600;
