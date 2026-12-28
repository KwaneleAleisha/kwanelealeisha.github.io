# API Specification

**Project:** Kwanele Aleisha Portfolio  
**Status:** Proposed API contract  
**Base URL:** Cloudflare Worker `workers.dev` hostname  
**API version:** `v1`

## 1. Overview

The API provides public project retrieval and protected administration functionality.

The frontend communicates with the backend over HTTPS.

All endpoints must validate incoming requests. Protected endpoints must independently verify the administrator's session and authorization.

The API must never rely on frontend route protection as an authorization mechanism.

## 2. Base URL

The initial API will use a Cloudflare-provided Worker hostname.

Example:

```text
https://<worker-name>.<account-subdomain>.workers.dev/api/v1
```

The actual hostname must be configured through environment variables rather than hardcoded throughout the frontend.

## 3. Response Format

Successful responses should use a consistent JSON structure.

### Success

```json
{
  "success": true,
  "data": {}
}
```

### Error

```json
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The supplied request is invalid."
  }
}
```

Validation errors may include field-level details.

The API must not expose internal stack traces, secrets, database credentials, or sensitive implementation details.

## 4. Authentication Endpoints

### GET `/auth/github`

Starts GitHub OAuth authentication.

Responsibilities:

- Generate a cryptographically secure OAuth state value.
- Store the state with a short expiration.
- Redirect the administrator to GitHub authorization.
- Request only the permissions required for identity verification.

The state must be validated during the callback.

### GET `/auth/github/callback`

Handles the GitHub OAuth callback.

Responsibilities:

1. Validate the OAuth state.
2. Reject expired or previously used state values.
3. Exchange the authorization code server-side.
4. Retrieve the authenticated GitHub profile.
5. Verify the authenticated numeric GitHub user ID using the server-side administrator allowlist.
6. Reject unauthorized accounts.
7. Create a short-lived, single-use login ticket if the authentication proof of concept uses that flow.
8. Redirect to the approved frontend origin.

The authorization code and GitHub client secret must never be exposed to frontend JavaScript.

### POST `/auth/session/exchange`

Exchanges a short-lived login ticket within the tested embedded session-establishment context.

Responsibilities:

- Validate the ticket.
- Confirm that it has not expired.
- Confirm that it has not previously been used.
- Confirm the associated administrator remains authorized.
- Consume the ticket atomically.
- Establish the secure HttpOnly session cookie.

The cross-site cookie behavior remains subject to the browser proof of concept.

### GET `/auth/session`

Returns the current authenticated administrator's session information.

The endpoint returns verified administrator identity and expiry only:

```json
{
  "success": true,
  "data": {
    "githubUserId": "202992844",
    "githubLogin": "verified-github-login",
    "expiresAt": "2030-01-01T00:30:00.000Z"
  }
}
```

The response must not contain the raw session credential.

An unauthenticated request must return HTTP `401`.

### POST `/auth/session/csrf`

Recovers a session-bound CSRF token for an authenticated browser tab that has
the HttpOnly session cookie but no token in its tab-scoped `sessionStorage`.
The request must include an active session cookie and the exact allowed
`Origin`. The response contains the raw token for immediate storage in
`sessionStorage`; only its SHA-256 hash is persisted. Recovered tokens are
additive and do not invalidate another active tab's token. The endpoint does
not replace CSRF protection on later state-changing requests.

### POST `/auth/logout`

Terminates the current session.

Responsibilities:

- Validate the session.
- Apply CSRF protection.
- Revoke the server-side session.
- Expire the session cookie.

## 5. Public Project Endpoints

### GET `/projects`

Returns published projects only.

Supported query parameters:

| Parameter | Description |
|---|---|
| `category` | Filter by category |
| `technology` | Filter by technology |
| `featured` | Filter featured projects |
| `limit` | Maximum number of returned records |
| `cursor` | Pagination cursor |

Public responses must never expose draft records or administrative metadata.

Projects should be ordered using their display order, with a predictable secondary ordering.

### GET `/projects/:slug`

Returns a single published project.

If the project does not exist or is not published, return HTTP `404`.

The endpoint must not reveal whether an unpublished project exists.

## 6. Administrative Project Endpoints

Every endpoint in this section requires a valid administrator session and CSRF protection for state-changing requests.

### GET `/admin/projects`

Returns projects visible to administrators, including drafts and published projects.

Supported query parameters:

| Parameter | Description |
|---|---|
| `status` | Filter by draft or published |
| `category` | Filter by category |
| `featured` | Filter featured projects |
| `search` | Search project titles and descriptions |
| `limit` | Maximum number of returned records |
| `offset` | Pagination offset |
| `deleted` | `true` includes soft-deleted projects; omitted or `false` returns active projects only |

### GET `/admin/projects/stats`

Returns exact aggregate counts for the authenticated administrator dashboard:

```json
{
  "totalActiveProjects": 0,
  "publishedProjects": 0,
  "draftProjects": 0,
  "featuredProjects": 0,
  "deletedProjects": 0
}
```

The endpoint is administrator-authenticated and does not expose statistics publicly.

### POST `/admin/projects`

Creates a project.

Example request:

```json
{
  "title": "Project Title",
  "description": "Project description.",
  "purpose": "Why the project was created.",
  "significance": "What makes the project important.",
  "category": "Web Development",
  "technologies": [
    "React",
    "TypeScript",
    "Tailwind CSS"
  ],
  "videoLinks": [
    { "url": "https://youtu.be/example", "title": "Project walkthrough" }
  ],
  "githubUrl": null,
  "liveDemoUrl": null,
  "status": "draft",
  "featured": false,
  "displayOrder": 0
}
```

The API must validate the supplied data. `videoLinks` accepts HTTPS YouTube and Vimeo URLs and stores provider-safe embed URLs. There is no application-level count limit for project images or video links.

New projects should default to draft status unless an explicitly authorized publishing operation is requested.

### GET `/admin/projects/:id`

Returns the complete administrative representation of a project, including drafts, deletion metadata, and media references. Authorized administrators can retrieve soft-deleted projects.

### PATCH `/admin/projects/:id`

Updates an existing project.

The API must validate all supplied fields, enforce unique slugs, and update the modification timestamp.

### DELETE `/admin/projects/:id`

Deletes a project.

Deletion is a CSRF-protected soft delete, is audited, and preserves project media records and R2 object references.

### POST `/admin/projects/:id/restore`

Restores a soft-deleted project. The endpoint requires an active administrator session, an exact allowed `Origin`, and a valid session-bound CSRF token. Restoration clears `deleted_at` and `deleted_by`, preserves all project content and media, updates `updated_at`, and records a `project.restored` audit event atomically with the restoration.

## 7. Publishing and Preview

### POST `/admin/projects/:id/publish`

Publishes a project after validating that all required publishing fields and media references are valid.

### POST `/admin/projects/:id/unpublish`

Changes a published project back to draft status.

### GET `/admin/projects/:id/preview`

Returns a preview representation of a project, including draft content.

This endpoint must require administrator authentication.

Draft previews must not become publicly accessible through the public project endpoints.

## 8. Media Endpoints

The project editor is the user-facing media workflow. It uploads and associates images through the authenticated media endpoints while project video links are saved with the project update. The underlying media routes remain reusable service boundaries; there is no separate media navigation item in the admin UI.

### POST `/admin/media`

Uploads an image.

The endpoint must:

- Require an authenticated administrator.
- Validate the request and CSRF token.
- Validate the file size.
- Validate the declared MIME type.
- Inspect the file signature.
- Reject unsupported formats.
- Generate a safe, unique object key.
- Store the object in the configured R2 bucket.
- Store the associated metadata.
- Return the media identifier and display URL.

The frontend must not receive R2 credentials.

### DELETE `/admin/media/:id`

Deletes a media object when it is no longer referenced by a project.

The backend must verify that the media is not currently required by another project.

### GET `/media/:key`

Provides controlled public access to media approved for public display.

The Worker must ensure that private or unpublished project media is not exposed through this endpoint.

## 9. Project Data Model

A project should contain:

| Field | Description |
|---|---|
| `id` | Unique identifier |
| `title` | Project name |
| `slug` | Unique URL-friendly identifier |
| `description` | Project description |
| `purpose` | Reason for creating the project |
| `significance` | Project value or importance |
| `category` | Project category |
| `technologies` | Associated technologies and tools |
| `thumbnailMediaId` | Thumbnail reference |
| `galleryMediaIds` | Up to seven image references |
| `videos` | Up to two external video references |
| `githubUrl` | Optional GitHub URL |
| `liveDemoUrl` | Optional live demonstration URL |
| `status` | Draft or published |
| `featured` | Featured project flag |
| `displayOrder` | Display priority |
| `createdAt` | Creation timestamp |
| `updatedAt` | Last modification timestamp |
| `publishedAt` | Publication timestamp, when applicable |

The database may normalize technologies and media references into separate tables.

## 10. Validation Rules

The backend must enforce:

- Required project title.
- Valid and unique slug.
- Valid project status.
- Valid category.
- Valid technology entries.
- No application-level gallery image count limit.
- No application-level external video count limit.
- Valid thumbnail reference.
- Valid GitHub and live demonstration URLs.
- Valid Google Drive video embed references.
- Valid media ownership and references.
- Valid featured and display-order values.

Client-side validation is supplementary. Server-side validation is mandatory.

## 11. HTTP Status Codes

| Status | Meaning |
|---|---|
| `200` | Successful request |
| `201` | Resource created |
| `204` | Successful request with no response body |
| `400` | Invalid request |
| `401` | Authentication required |
| `403` | Authenticated but unauthorized or CSRF validation failed |
| `404` | Resource not found |
| `409` | Conflict, such as duplicate slug |
| `413` | Request or file too large |
| `415` | Unsupported media type |
| `422` | Request validation failed |
| `429` | Rate limit exceeded |
| `500` | Internal server error |

## 12. API Security Requirements

- HTTPS is mandatory.
- Protected endpoints require server-validated sessions.
- State-changing requests require CSRF protection.
- CORS must allow only the approved frontend origin.
- Credentialed requests must never use wildcard CORS origins.
- Authentication and upload endpoints must be rate-limited.
- Public project endpoints must expose published projects only.
- Administrative responses must not expose secrets or raw session credentials.
- Error messages must not disclose internal implementation details.

## 13. API Versioning

All application endpoints use the `/api/v1` prefix.

Breaking API changes should be introduced through a new version rather than silently changing existing contracts.

## 14. Implementation Status

This document defines the proposed API contract.

The routes are specifications, not proof that the endpoints have been implemented.

Authentication endpoints dependent on the cross-site session design remain subject to the browser proof of concept.
