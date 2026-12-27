# Operations Guide

## Routine checks

- Review Worker error rates and request volume.
- Monitor D1 storage and query usage.
- Monitor R2 storage and operation usage.
- Review authentication failures and rate-limit events.
- Confirm public project pages load correctly.
- Check external Google Drive embeds periodically.
- Review dependency updates and security advisories.

## Content administration

1. Sign in using an allowlisted GitHub account.
2. Create a project as a draft.
3. Complete required content and links.
4. Upload/select a thumbnail and gallery images.
5. Add up to two approved video embeds if needed.
6. Preview the draft.
7. Publish only after reviewing the public presentation.
8. Unpublish if content must be withdrawn.
9. Delete only after confirming that removal is intended.

## Administrator access management

- Maintain exactly two approved GitHub usernames unless the project owner explicitly changes the requirement.
- Update the Worker allowlist through protected configuration.
- Do not add administrator management to the public-facing dashboard.
- If an account is compromised, remove it from the allowlist, revoke active sessions, rotate relevant secrets if needed, and review audit events.

## Media maintenance

- Use descriptive alt text.
- Avoid uploading duplicate or unnecessarily large images.
- Remove unused media through the admin interface.
- Periodically reconcile R2 objects against D1 records.
- Investigate failed cleanup operations and retry safely.

## Incident response

### Suspected account compromise
1. Remove the affected GitHub login from the allowlist.
2. Revoke active sessions.
3. Secure the GitHub account and review its security activity.
4. Rotate application secrets if exposure is suspected.
5. Review audit events and recent content changes.
6. Restore affected content if necessary.

### Secret exposure
1. Revoke/rotate the exposed credential immediately.
2. Update Worker secrets.
3. Review logs and repository history.
4. Determine whether unauthorized access occurred.
5. Document the incident and preventive action.

### API or database outage
1. Check Worker deployment and service status.
2. Inspect errors without exposing secrets.
3. Check D1 availability and quota usage.
4. Check recent migrations.
5. Roll back the Worker if a release caused the outage.
6. Restore data only from a verified backup/export if required.

### Unexpected cost or quota issue
1. Inspect the provider dashboard and current plan.
2. Disable or reduce nonessential usage if safe.
3. Do not upgrade to a paid plan without explicit approval.
4. Record the cause and mitigation.

## Backup and recovery

Define a scheduled export/backup process before production launch. Test restoration in a separate environment. R2 object backups and D1 exports must both be considered; a database-only backup does not preserve image bytes.

## Change management

Record material changes to:
- API contracts.
- Database schema.
- OAuth scopes and callback URLs.
- Administrator allowlist.
- CORS origins.
- Storage delivery configuration.
- Cloudflare plan or pricing assumptions.

Update the relevant documentation and architecture decision records with each change.
