import type { AdminAuditEventRow } from '../types/database';

export function prepareAuditEventInsert(
  db: D1Database,
  event: AdminAuditEventRow,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO admin_audit_events
        (id, github_user_id, action, resource_type, resource_id, outcome, created_at, metadata_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      event.id,
      event.github_user_id,
      event.action,
      event.resource_type,
      event.resource_id,
      event.outcome,
      event.created_at,
      event.metadata_json,
    );
}

export function prepareConditionalAuditEventInsert(
  db: D1Database,
  event: AdminAuditEventRow,
  resourceId: string,
  updatedAt: string,
): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO admin_audit_events
        (id, github_user_id, action, resource_type, resource_id, outcome, created_at, metadata_json)
       SELECT ?, ?, ?, ?, ?, ?, ?, ?
       WHERE EXISTS (SELECT 1 FROM projects WHERE id = ? AND updated_at = ?)`,
    )
    .bind(
      event.id,
      event.github_user_id,
      event.action,
      event.resource_type,
      event.resource_id,
      event.outcome,
      event.created_at,
      event.metadata_json,
      resourceId,
      updatedAt,
    );
}
