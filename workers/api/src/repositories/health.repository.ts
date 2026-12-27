interface ConnectivityRow {
  readonly ok: number;
}

export async function checkDatabaseConnectivity(
  db: D1Database,
): Promise<boolean> {
  const row = await db.prepare('SELECT 1 AS ok').first<ConnectivityRow>();
  return row?.ok === 1;
}
