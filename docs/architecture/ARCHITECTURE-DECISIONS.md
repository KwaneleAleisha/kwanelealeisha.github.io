# Architecture Decision Records

This file records the current planning decisions. A decision marked **Proposed** is not yet implemented.

## ADR-001: Keep the frontend on GitHub Pages
**Status:** Proposed

**Decision:** Retain React/Vite and GitHub Pages for static frontend delivery.

**Reason:** The current portfolio already uses this deployment model. Dynamic content and privileged operations will be provided by a separate API.

**Consequence:** The frontend cannot hold secrets or perform privileged database operations.

## ADR-002: Use Cloudflare Workers for the API
**Status:** Proposed

**Decision:** Use a Worker as the serverless backend.

**Reason:** Provides server-side logic without maintaining a traditional server.

**Consequence:** Runtime constraints, request limits, and current plan terms must be checked.

## ADR-003: Use D1 for structured data
**Status:** Proposed

**Decision:** Store project and media metadata in D1.

**Reason:** Project data is relational and benefits from SQL queries and migrations.

**Consequence:** Schema changes require versioned migrations.

## ADR-004: Use R2 for image storage
**Status:** Proposed

**Decision:** Store image binaries in R2 and references/metadata in D1.

**Reason:** Separates object storage from relational content.

**Consequence:** Upload and database operations require compensating cleanup if one succeeds and the other fails.

## ADR-005: GitHub OAuth with an explicit allowlist
**Status:** Proposed

**Decision:** Authenticate through GitHub OAuth and authorize only two configured GitHub accounts.

**Reason:** No public registration is needed; the two named accounts are the complete administrator set.

**Consequence:** The Worker must verify identity server-side and read the allowlist from protected configuration.

## ADR-006: Equal administrator permissions
**Status:** Approved as a requirement

**Decision:** Both allowlisted accounts have identical capabilities.

**Reason:** The user explicitly requires equal permissions.

**Consequence:** No owner/editor role distinction is introduced in the initial release.

## ADR-007: Google Drive for videos
**Status:** Proposed

**Decision:** Store external Google Drive embed references, not video files.

**Reason:** Avoids implementing video upload, processing, and storage.

**Consequence:** Embed permissions, playback, and availability depend on Google Drive settings.

## ADR-008: Free-tier-first infrastructure
**Status:** Approved as a constraint

**Decision:** Prefer genuinely free plans and quotas; do not enable paid resources without explicit approval.

**Reason:** Cost control is a project requirement.

**Consequence:** Verify current quotas, eligibility, overage behavior, and possible charges before provisioning. Reassess architecture if free limits are insufficient.
