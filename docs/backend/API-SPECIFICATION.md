# API Specification

**Status:** Proposed contract. Confirm route names, response envelopes, and pagination before implementation.

Base path: `/api/v1`

## General conventions

- JSON request/response bodies unless uploading multipart media.
- HTTPS only.
- Use consistent error responses.
- Validate all inputs server-side.
- Use parameterized database statements.
- Admin routes require a valid session and CSRF protection for state-changing requests.
- Public routes return published records only.

Example error:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request contains invalid fields."
  }
}
```

## Public endpoints

| Method | Route | Purpose |
|---|---|---|
| GET | `/projects` | List published projects |
| GET | `/projects/:slug` | Get one published project |
| GET | `/categories` | List categories used by published projects |

Optional query parameters for listing:
- `category`
- `featured`
- `limit`
- `cursor` or `page`

Set safe maximum page sizes. Do not return draft records, internal IDs where unnecessary, admin metadata, or private storage details.

## Authentication endpoints

| Method | Route | Purpose |
|---|---|---|
| GET | `/auth/github` | Start GitHub OAuth |
| GET | `/auth/github/callback` | Validate callback and create session |
| GET | `/auth/session` | Return current authenticated admin identity/status |
| POST | `/auth/logout` | Revoke session and clear cookie |

The callback must validate one-time OAuth state and verify identity server-side.

## Admin endpoints

| Method | Route | Purpose |
|---|---|---|
| GET | `/admin/projects` | List all projects, including drafts |
| POST | `/admin/projects` | Create project |
| GET | `/admin/projects/:id` | Get project for editing |
| PUT | `/admin/projects/:id` | Replace/update project fields |
| DELETE | `/admin/projects/:id` | Delete project |
| POST | `/admin/projects/:id/images` | Upload image |
| PATCH | `/admin/projects/:id/images/reorder` | Update image order |
| DELETE | `/admin/projects/:id/images/:imageId` | Remove image |
| POST | `/admin/projects/:id/videos` | Add video reference |
| DELETE | `/admin/projects/:id/videos/:videoId` | Remove video reference |
| POST | `/admin/projects/:id/publish` | Publish project |
| POST | `/admin/projects/:id/unpublish` | Return project to draft |

All admin endpoints must independently authenticate and authorize the request. A frontend route guard is not sufficient.

## Project create/update payload

```json
{
  "title": "Example project",
  "slug": "example-project",
  "summary": "A short summary.",
  "description": "Project description.",
  "purpose": "What the project was built to achieve.",
  "significance": "Why the project matters.",
  "category": "Web Development",
  "technologies": ["React", "TypeScript", "Cloudflare"],
  "githubUrl": "https://github.com/example/repository",
  "liveDemoUrl": "https://example.com",
  "status": "draft",
  "featured": false,
  "displayOrder": 10
}
```

The server validates slug uniqueness, field lengths, URL schemes, enum values, and list limits. New projects default to `draft`.

## Image upload

- Content type: `multipart/form-data`.
- Field: `file`.
- Optional fields: `altText`, `isThumbnail`.
- Enforce the seven-image maximum server-side.
- Allow only approved raster image formats; reject SVG unless a safe sanitization strategy is explicitly implemented.
- Validate actual file content where practical, not only the client-supplied MIME header.
- Enforce a documented maximum file size.
- Generate the R2 key on the server.

## Video reference

Accept only approved Google Drive URL formats. Parse and normalize the URL server-side; do not allow arbitrary iframe HTML or arbitrary embed origins. Enforce a maximum of two video references per project.

## Status codes

- `200` successful read/update.
- `201` created.
- `204` successful delete with no response body.
- `400` malformed request.
- `401` no valid session.
- `403` authenticated but not authorized / CSRF failure.
- `404` resource not found.
- `409` duplicate slug or conflicting state.
- `413` upload too large.
- `415` unsupported media type.
- `422` semantic validation failure.
- `429` rate limit exceeded.
- `500` unexpected server error.

Avoid returning stack traces or internal exception details to clients.
