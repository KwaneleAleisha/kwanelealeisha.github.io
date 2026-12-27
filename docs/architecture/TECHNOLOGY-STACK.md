# Technology Stack

| Layer | Technology | Responsibility |
|---|---|---|
| Frontend | React 19 | UI and client-side application |
| Build tool | Vite 8 | Development server and production build |
| Styling | Tailwind CSS 4 | Responsive styling |
| Animation | GSAP 3 | Existing portfolio motion |
| Static hosting | GitHub Pages | Frontend delivery |
| API runtime | Cloudflare Workers | Server-side routes and business logic |
| Database | Cloudflare D1 | Relational project and session data |
| Object storage | Cloudflare R2 | Image files |
| Authentication | GitHub OAuth | Administrator identity |
| Video | Google Drive embeds | External video hosting |
| Source control | GitHub | Version control and CI/CD |

## Selection notes

### Cloudflare Workers
Provides a serverless runtime for API logic and OAuth callbacks. Use the free plan only if current limits and eligibility meet the application's needs.

### D1
SQLite-compatible managed database suitable for a small relational content system. Use migrations; do not treat it as a local SQLite database file.

### R2
Object storage for images. Keep file bytes out of D1. Confirm current storage, operation, and delivery terms before production.

### GitHub OAuth
Authentication establishes identity; the application allowlist decides who is an administrator. OAuth does not automatically grant portfolio access to every GitHub user.

## Version policy

Pin and document runtime and package versions during implementation. Review compatibility before upgrading major versions. Keep dependency lockfiles committed.
