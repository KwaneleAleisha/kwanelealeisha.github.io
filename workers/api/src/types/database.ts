export type ProjectStatus = 'draft' | 'published' | 'archived';

export type VideoProvider = 'google_drive' | 'r2' | 'youtube' | 'vimeo';

export type AuditOutcome = 'success' | 'failure' | 'denied';

export interface ProjectRow {
  readonly id: string;
  readonly title: string;
  readonly slug: string;
  readonly summary: string;
  readonly description: string;
  readonly purpose: string;
  readonly significance: string;
  readonly category: string;
  readonly technologies_json: string;
  readonly github_url: string | null;
  readonly live_demo_url: string | null;
  readonly status: ProjectStatus;
  readonly featured: 0 | 1;
  readonly display_order: number;
  readonly created_at: string;
  readonly updated_at: string;
  readonly published_at: string | null;
  readonly deleted_at: string | null;
  readonly deleted_by: string | null;
  readonly archived_at?: string | null;
  readonly archived_by?: string | null;
}

export interface MediaAssetRow {
  readonly id: string;
  readonly object_key: string;
  readonly original_filename: string;
  readonly mime_type: string;
  readonly media_type: 'image' | 'video';
  readonly size_bytes: number;
  readonly project_id: string | null;
  readonly alt_text: string;
  readonly display_order: number;
  readonly is_thumbnail: 0 | 1;
  readonly created_at: string;
}

export interface ProjectImageRow {
  readonly id: string;
  readonly project_id: string;
  readonly object_key: string;
  readonly alt_text: string;
  readonly mime_type: string;
  readonly size_bytes: number;
  readonly display_order: number;
  readonly is_thumbnail: 0 | 1;
  readonly created_at: string;
}

export interface ProjectVideoRow {
  readonly id: string;
  readonly project_id: string;
  readonly provider: VideoProvider;
  readonly embed_url: string;
  readonly title: string | null;
  readonly display_order: number;
  readonly created_at: string;
}

export interface ProjectVideoLinkRow {
  readonly id: string;
  readonly project_id: string;
  readonly provider: 'youtube' | 'vimeo';
  readonly video_url: string;
  readonly video_id: string;
  readonly embed_url: string;
  readonly title: string | null;
  readonly display_order: number;
  readonly created_at: string;
}

export interface AdminSessionRow {
  readonly id: string;
  readonly github_user_id: string;
  readonly github_login: string;
  readonly csrf_token_hash: string;
  readonly created_at: string;
  readonly expires_at: string;
  readonly revoked_at: string | null;
}

export interface OAuthStateRow {
  readonly state_hash: string;
  readonly created_at: string;
  readonly expires_at: string;
  readonly used_at: string | null;
}

export interface LoginTicketRow {
  readonly ticket_hash: string;
  readonly github_user_id: string;
  readonly github_login: string;
  readonly created_at: string;
  readonly expires_at: string;
  readonly used_at: string | null;
}

export interface AdminAuditEventRow {
  readonly id: string;
  readonly github_user_id: string;
  readonly action: string;
  readonly resource_type: string;
  readonly resource_id: string | null;
  readonly outcome: AuditOutcome;
  readonly created_at: string;
  readonly metadata_json: string;
}
