import type { VideoProvider } from './database';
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

export interface PublicProjectImage {
  readonly id: string;
  readonly url: string;
  readonly altText: string;
  readonly displayOrder: number;
  readonly isThumbnail: boolean;
}

export interface PublicProjectVideo {
  readonly id: string;
  readonly provider: VideoProvider;
  readonly embedUrl: string;
  readonly title: string | null;
  readonly displayOrder: number;
}

export interface PublicProject {
  readonly id: string;
  readonly title: string;
  readonly slug: string;
  readonly summary: string;
  readonly description: string;
  readonly purpose: string;
  readonly significance: string;
  readonly category: string;
  readonly technologies: readonly string[];
  readonly githubUrl: string | null;
  readonly liveDemoUrl: string | null;
  readonly featured: boolean;
  readonly displayOrder: number;
  readonly thumbnail: PublicProjectImage | null;
  readonly images: readonly PublicProjectImage[];
  readonly videos: readonly PublicProjectVideo[];
  readonly publishedAt: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface ProjectPagination {
  readonly limit: number;
  readonly hasMore: boolean;
  readonly nextCursor: string | null;
}

export interface PublicProjectsListData {
  readonly items: readonly PublicProject[];
  readonly pagination: ProjectPagination;
}

export interface AdminProjectImage {
  readonly id: string;
  readonly objectKey: string;
  readonly url: string;
  readonly altText: string;
  readonly mimeType: string;
  readonly sizeBytes: number;
  readonly displayOrder: number;
  readonly isThumbnail: boolean;
  readonly createdAt: string;
}

export interface AdminProjectVideo {
  readonly id: string;
  readonly provider: VideoProvider;
  readonly embedUrl: string;
  readonly title: string | null;
  readonly displayOrder: number;
  readonly createdAt: string;
  readonly url?: string;
}

export interface AdminProject extends PublicProject {
  readonly status: 'draft' | 'published' | 'archived';
  readonly deletedAt: string | null;
  readonly deletedBy: string | null;
  readonly archivedAt: string | null;
  readonly archivedBy: string | null;
  readonly images: readonly AdminProjectImage[];
  readonly videos: readonly AdminProjectVideo[];
}

export interface AdminProjectsListData {
  readonly items: readonly AdminProject[];
  readonly pagination: {
    readonly limit: number;
    readonly offset: number;
    readonly hasMore: boolean;
  };
}

export interface AdminProjectStatsData {
  readonly totalActiveProjects: number;
  readonly publishedProjects: number;
  readonly draftProjects: number;
  readonly featuredProjects: number;
  readonly deletedProjects: number;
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
