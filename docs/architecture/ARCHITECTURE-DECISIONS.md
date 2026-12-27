# System Architecture

**Project:** Kwanele Aleisha Portfolio  
**Status:** Proposed architecture  
**Frontend:** https://kwanelealeisha.github.io

## 1. Overview

The portfolio will remain a static React application hosted through GitHub Pages. A separate Cloudflare backend will provide project management, administrator authentication, database access, and media handling.

The architecture separates the public portfolio from the administration system.

The public website displays published projects. Authorized administrators use a protected dashboard to create, edit, preview, publish, unpublish, and delete projects.

## 2. Architecture

```text
                         VISITORS
                            |
                            v
              GitHub Pages - React / Vite
              kwanelealeisha.github.io
                            |
                            | HTTPS API requests
                            v
                 Cloudflare Worker API
                    workers.dev
                            |
              +-------------+-------------+
              |             |             |
              v             v             v
         Cloudflare D1  Cloudflare R2  GitHub OAuth
         Project data  Project media  Admin identity
              |
              v
       Published project records


ADMINISTRATOR
      |
      v
GitHub OAuth
      |
      v
Cloudflare Worker
      |
      v
GitHub identity verification
      |
      v
Server-side administrator allowlist
      |
      v
Protected administration API
      |
      +---- Project management
      +---- Media management
      +---- Publishing controls
      +---- Draft previews
```

## 3. Frontend

**Technology:** React, Vite, JavaScript/TypeScript, Tailwind CSS.

**Hosting:** GitHub Pages.

**Production URL:** `https://kwanelealeisha.github.io`

The frontend is responsible for:

- Displaying published projects.
- Displaying project details.
- Providing category and technology filtering.
- Providing the administrator login interface.
- Providing the protected administration dashboard.
- Supporting project creation and editing.
- Supporting draft previews.
- Uploading project images.
- Displaying externally hosted project videos.

The frontend must never be treated as the security boundary. Hiding dashboard routes or buttons does not protect backend resources.

All protected operations must be authorized independently by the Worker API.

## 4. Backend API

**Technology:** Cloudflare Workers.

**Initial API hostname:** A Cloudflare-provided `workers.dev` hostname.

The Worker is responsible for:

- GitHub OAuth initiation and callback handling.
- GitHub identity verification.
- Administrator authorization.
- Session management.
- Project CRUD operations.
- Publishing and unpublishing projects.
- Media upload and deletion.
- Public project retrieval.
- Draft preview authorization.
- Request validation and security enforcement.

The API must not trust administrator usernames, roles, project permissions, or authentication state supplied by the frontend.

## 5. Database

**Technology:** Cloudflare D1.

D1 stores structured application data.

Initial entities:

- Projects
- Project technologies
- Project media metadata
- Administrator sessions
- OAuth state records
- Login tickets
- Audit events

Project records must support:

- Unique slugs.
- Titles and descriptions.
- Project purpose and significance.
- Categories.
- Multiple technologies and tools.
- Thumbnail references.
- Gallery image references.
- External video references.
- GitHub and live demonstration URLs.
- Draft and published states.
- Featured status.
- Display ordering.
- Creation and update timestamps.

The database schema will be documented and managed through version-controlled migrations.

## 6. Media Storage

**Technology:** Cloudflare R2.

R2 stores uploaded project images.

The initial design keeps the R2 bucket private. The Worker provides controlled media access, allowing published project images to be displayed without exposing administrative upload operations.

The Worker must validate uploads before storing them.

Google Drive is used for externally hosted videos. Videos are embedded through validated Google Drive embed URLs rather than uploaded to R2.

Project media limits:

- Maximum seven gallery images per project.
- Maximum two videos per project.
- One thumbnail reference per project.

The exact image file-size and supported-format limits must be established before implementation.

## 7. Authentication and Authorization

GitHub OAuth is the identity provider.

The Worker verifies the authenticated GitHub account using GitHub's API.

Administrator access is restricted through a server-side allowlist containing exactly two authorized GitHub usernames.

Both authorized accounts receive the same administrator permissions.

The frontend must not determine administrator authorization.

### Cross-site authentication consideration

The frontend and API will initially use different sites:

- Frontend: `kwanelealeisha.github.io`
- API: a Cloudflare `workers.dev` hostname.

This creates a cross-site authentication boundary.

A normal cookie-based session cannot simply be assumed to work across these hosts. Browser third-party-cookie restrictions must be considered.

The proposed approach is to investigate a short-lived, single-use login ticket and a browser-supported partitioned HttpOnly cookie (CHIPS).

The intended flow is:

1. The administrator starts GitHub OAuth.
2. GitHub redirects to the Worker callback.
3. The Worker verifies the GitHub identity and allowlist.
4. The Worker issues a short-lived, single-use login ticket.
5. The frontend transfers the ticket to a Worker-controlled embedded session-establishment context.
6. The Worker attempts to establish a partitioned HttpOnly session cookie in the frontend's browser partition.
7. The frontend makes authenticated API requests.

This is a proposed proof-of-concept flow, not a confirmed implementation.

The implementation must be tested in supported browsers, including login, session persistence, logout, revocation, and browser privacy configurations.

If this approach is unreliable, the authentication architecture must be reassessed before production. Security must not be weakened to make the integration work.

## 8. Public and Administrative Access

### Public access

Visitors can:

- View published projects.
- View published project details.
- View publicly available project images.
- Access externally hosted project videos.

Visitors cannot:

- Read drafts.
- Create or edit projects.
- Publish or unpublish projects.
- Upload or delete media.
- Access administrator sessions or internal records.

### Administrator access

Authorized administrators can:

- View all projects.
- Create projects.
- Edit projects.
- Delete projects.
- Upload and manage images.
- Manage external video references.
- Preview drafts.
- Publish projects.
- Unpublish projects.
- Manage featured projects and display order.

## 9. Environment Separation

Development and production must be configured independently.

Each environment should have its own:

- Worker environment configuration.
- D1 database.
- R2 bucket.
- OAuth configuration where appropriate.
- Secrets.
- Allowed frontend origin.

Development changes must not unintentionally affect production data.

## 10. Security Principles

The architecture follows these principles:

- HTTPS-only communication.
- Server-side identity verification.
- Server-side administrator authorization.
- HttpOnly session credentials.
- CSRF protection.
- Exact-origin CORS configuration.
- Strict request validation.
- Secure media handling.
- Short-lived OAuth state and login tickets.
- Session expiration and revocation.
- Audit logging for administrative actions.
- No secrets in frontend environment variables.
- No credentials committed to Git.

## 11. Hosting and Cost Constraints

The initial deployment must prioritize genuinely free Cloudflare and GitHub hosting options.

Before provisioning any resource, verify:

- Current free-tier eligibility.
- Usage quotas.
- Storage and request limits.
- Whether the service requires a paid plan.
- Whether overage billing can occur.
- Whether any feature automatically enables a paid resource.

No paid infrastructure, paid upgrades, or paid services may be enabled without explicit approval.

The existing GitHub Pages deployment must remain in place.

## 12. Implementation Status

This document describes the intended architecture.

The backend, database, storage, authentication, and administration dashboard must not be considered implemented until their respective development, testing, and deployment work has been completed.

Authentication is specifically blocked on a successful cross-site browser proof of concept.

