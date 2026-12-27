# User Roles and Permissions

## Roles

### Public visitor
Unauthenticated visitor of the public portfolio.

### Administrator
One of exactly two GitHub accounts configured in the Worker allowlist. Both accounts have identical permissions.

## Permission matrix

| Capability | Public visitor | Administrator |
|---|---:|---:|
| View published projects | Yes | Yes |
| View unpublished projects | No | Yes |
| Preview drafts | No | Yes |
| Create projects | No | Yes |
| Edit projects | No | Yes |
| Delete projects | No | Yes |
| Publish/unpublish | No | Yes |
| Upload/remove/reorder images | No | Yes |
| Manage video references | No | Yes |
| Manage featured/order fields | No | Yes |
| Access admin dashboard | No | Yes |

## Administrator identity

The Worker reads an allowlist from protected configuration, for example:

```text
ADMIN_GITHUB_USERS=github-login-one,github-login-two
```

The actual account names must be confirmed by the repository owner before implementation.

Important:
- Compare normalized GitHub login values consistently.
- Retrieve the identity from GitHub using the server-side OAuth access token.
- Never accept a username or admin flag from a browser request as proof of identity.
- Do not expose the allowlist as a public API.
- Removing an account from the allowlist must prevent it from obtaining or continuing to use admin access. Session validation should re-check authorization or use a short session lifetime with revocation support.

## No role hierarchy

There is no separate owner, editor, or moderator role in the initial version. Both configured administrators can perform all administrative actions.

## Account changes

Changing the allowlist is an operational configuration change. It must be performed by someone with access to the Cloudflare Worker environment and documented. The dashboard must not provide a way for an administrator to add arbitrary new administrators.
