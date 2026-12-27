# Functional Requirements

## Public portfolio

| ID | Requirement | Priority |
|---|---|---|
| PUB-01 | Visitors can view published projects. | Must |
| PUB-02 | Visitors can open a project detail view/page by slug. | Must |
| PUB-03 | Project details show description, purpose, significance, category, and technologies. | Must |
| PUB-04 | Project details can show a thumbnail and image gallery. | Must |
| PUB-05 | Project details can show up to two external videos. | Should |
| PUB-06 | Optional GitHub and live-demo links are displayed only when present. | Should |
| PUB-07 | Public APIs never return draft or unpublished projects. | Must |
| PUB-08 | Public UI handles loading, empty, and API error states. | Must |

## Authentication and administration

| ID | Requirement | Priority |
|---|---|---|
| ADM-01 | Administrators can initiate GitHub sign-in. | Must |
| ADM-02 | Only the two configured GitHub accounts are authorized. | Must |
| ADM-03 | Both administrators have identical permissions. | Must |
| ADM-04 | Unauthorized users cannot use admin APIs even if they open `/admin`. | Must |
| ADM-05 | Administrators can sign out. | Must |
| ADM-06 | Administrators can view all projects, including drafts. | Must |
| ADM-07 | Administrators can preview drafts without making them public. | Must |

## Project management

| ID | Requirement | Priority |
|---|---|---|
| PRJ-01 | Administrators can create projects. | Must |
| PRJ-02 | Administrators can view and search/manage existing projects. | Must |
| PRJ-03 | Administrators can update project content and metadata. | Must |
| PRJ-04 | Administrators can delete projects after confirmation. | Must |
| PRJ-05 | Administrators can set draft or published status. | Must |
| PRJ-06 | Administrators can mark projects as featured. | Should |
| PRJ-07 | Administrators can set display order. | Should |
| PRJ-08 | Project slugs are unique and URL-safe. | Must |

## Media management

| ID | Requirement | Priority |
|---|---|---|
| MED-01 | Administrators can upload a thumbnail/image. | Must |
| MED-02 | A project can have no more than seven gallery images. | Must |
| MED-03 | A project can reference no more than two videos. | Must |
| MED-04 | Images are stored in R2; metadata is stored in D1. | Must |
| MED-05 | Administrators can remove an image. | Must |
| MED-06 | Administrators can reorder gallery images. | Should |
| MED-07 | Uploads validate file type, size, and count on the server. | Must |
| MED-08 | Video references use approved external embed URLs. | Must |

## Content validation

- Title and slug are required.
- Slugs must be unique.
- Category must be a valid bounded string or selected from the configured category model.
- Technologies/tools are a bounded list of non-empty strings.
- Optional links must use allowed URL schemes, normally HTTPS.
- Description, purpose, and significance have documented maximum lengths.
- Image count and video count are enforced server-side.
- Draft and published states are explicit; a project must not become public by default on creation.

## Acceptance criteria

A requirement is complete only when implemented, tested, and verified in the deployed environment. A visible UI control without a working and authorized backend operation does not satisfy a requirement.
