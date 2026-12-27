# System Architecture

## 1. Context

The existing portfolio is a React 19 / Vite 8 frontend deployed as a static site on GitHub Pages. Static hosting cannot safely run server-side OAuth callbacks, maintain private sessions, or connect directly to a private database using privileged credentials.

The proposed architecture adds a serverless API while keeping the frontend static.

## 2. Logical architecture

```text
Visitor browser
    |
    v
GitHub Pages (React/Vite public portfolio)
    |
    | HTTPS requests
    v
Cloudflare Worker API
    |                  |
    v                  v
Cloudflare D1       Cloudflare R2
(project records)   (image objects)

Administrator browser
    |
    v
GitHub OAuth
    |
    v
Worker callback -> GitHub identity verification
    |
    v
Allowlist check -> secure session cookie
    |
    v
Admin API -> D1 / R2
```

## 3. Components

### Frontend
- Public project pages and portfolio navigation.
- Admin dashboard and forms.
- Calls the API over HTTPS.
- Does not contain OAuth client secrets, database credentials, R2 credentials, or authorization rules.
- Client-side route guards improve user experience but do not replace API authorization.

### Cloudflare Worker
- Public and admin API routes.
- GitHub OAuth initiation and callback.
- Identity verification and allowlist enforcement.
- Session creation, validation, and revocation.
- Input validation, CORS, CSRF checks, rate limiting, and error handling.
- D1 queries and R2 object operations.

### D1
- Stores project metadata, project-image associations, and session records if using database-backed sessions.
- Uses migrations tracked in source control.
- Stores object keys rather than image binary data.

### R2
- Stores image files.
- Objects use server-generated, non-guessable keys.
- Public delivery strategy must be selected deliberately: public bucket/custom domain or Worker-mediated delivery. Do not expose administrative bucket credentials.

### GitHub OAuth
- Provides administrator identity.
- Worker verifies the GitHub identity using the access token server-side.
- Authorization is determined by the Worker allowlist, not by GitHub profile claims supplied by the browser.

### Google Drive
- Hosts videos externally.
- The application stores only approved embed URLs or file identifiers.
- Video availability and sharing settings remain dependent on Google Drive configuration.

## 4. Request flows

### Public project listing
1. Browser requests `GET /api/v1/projects`.
2. Worker queries only published projects.
3. Worker returns safe public fields and media URLs.
4. Browser renders the results.

### Administrator login
1. Browser navigates to the Worker OAuth start route.
2. Worker creates and stores a one-time OAuth state value.
3. Worker redirects to GitHub authorization.
4. GitHub redirects to the Worker callback.
5. Worker validates state and exchanges the code server-side.
6. Worker retrieves the authenticated GitHub user.
7. Worker checks the login against the configured allowlist.
8. Worker creates a session and sets a secure cookie.
9. Browser returns to the admin application.

### Project update
1. Admin UI sends a mutation request with the session cookie and CSRF token.
2. Worker validates session, origin, CSRF token, and administrator allowlist status.
3. Worker validates the payload.
4. Worker updates D1.
5. Worker returns the updated record.

### Image upload
1. Admin sends an authenticated multipart upload.
2. Worker validates session, CSRF, project ownership/existence, file size, MIME type, and image count.
3. Worker generates an object key and writes the image to R2.
4. Worker records image metadata in D1.
5. If the D1 write fails, Worker attempts to remove the newly written object to avoid an orphan.

## 5. Environments

At minimum:
- Development: isolated Worker environment, D1 database, R2 bucket, OAuth callback, and secrets.
- Production: separate Worker environment, D1 database, R2 bucket, OAuth application configuration, and secrets.

Never reuse production secrets in local development. Keep development and production data separate.

## 6. Availability and failure behavior

- Public pages should show a useful loading, empty, or error state if the API is unavailable.
- Do not silently display drafts or stale private content.
- Admin actions should report failure and preserve unsaved form state where possible.
- Database migrations must be applied deliberately and verified.
- R2 and D1 operations are not one atomic transaction; implement compensating cleanup for partial failures.

## 7. Architecture boundaries

GitHub Pages is a static frontend host, not the API runtime. D1 is managed serverless SQL, not a SQLite file committed to the repository. R2 stores binary objects; D1 stores metadata and references.
