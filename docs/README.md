# Portfolio Management Documentation

This documentation defines the proposed project-management system for the **KwaneleAleisha portfolio**.

It is a planning baseline, not evidence that the backend or Cloudflare resources have already been created. Implementation details may be refined during development, with changes recorded in `architecture/ARCHITECTURE-DECISIONS.md`.

## Documentation map

- [Project plan](PROJECT-PLAN.md)
- [System architecture](architecture/SYSTEM-ARCHITECTURE.md)
- [Technology stack](architecture/TECHNOLOGY-STACK.md)
- [Architecture decisions](architecture/ARCHITECTURE-DECISIONS.md)
- [Functional requirements](requirements/FUNCTIONAL-REQUIREMENTS.md)
- [Roles and permissions](requirements/USER-ROLES-AND-PERMISSIONS.md)
- [Database design](backend/DATABASE-DESIGN.md)
- [API specification](backend/API-SPECIFICATION.md)
- [Authentication](backend/AUTHENTICATION.md)
- [Security requirements](security/SECURITY-REQUIREMENTS.md)
- [Threat model](security/THREAT-MODEL.md)
- [Cloudflare setup](deployment/CLOUDFLARE-SETUP.md)
- [Deployment guide](deployment/DEPLOYMENT-GUIDE.md)
- [Operations guide](deployment/OPERATIONS-GUIDE.md)

## Current status

**Status: Planning / not implemented.**

The existing React/Vite portfolio remains a static GitHub Pages site. These documents describe the intended evolution into a portfolio with a protected administration area and a serverless content API.

## Core design

- React/Vite remains the public frontend and is hosted on GitHub Pages.
- Cloudflare Workers provides the API and server-side authentication.
- Cloudflare D1 stores structured project data.
- Cloudflare R2 stores uploaded image files.
- GitHub OAuth authenticates administrators.
- Google Drive videos are embedded from externally hosted links.
- Exactly two GitHub accounts are allowlisted as administrators; both have identical permissions.

## Important cost policy

Use genuinely free plans and free quotas wherever possible. Verify current eligibility, quotas, retention, and overage behavior before provisioning. Do not enable a paid plan, paid add-on, or billable resource without explicit approval. Free-tier limits and product terms can change.
