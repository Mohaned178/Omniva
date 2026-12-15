import type pg from 'pg';

/** One workspace-owned table and how row-level security stands on it. */
export interface TableIsolation {
  readonly table: string;
  readonly isEnabled: boolean;
  readonly isForced: boolean;
  readonly policies: number;
}

/**
 * Every table of the `public` schema that belongs to a workspace (the `workspace` table itself,
 * and each with a `workspace_id` column), and whether row-level security is on, forced and
 * backed by a policy (ADR 0009).
 */
export async function workspaceOwnedTables(
  client: Pick<pg.Client, 'query'>,
): Promise<readonly TableIsolation[]> {
  const { rows } = await client.query<TableIsolation>(`
    SELECT c.relname AS "table",
           c.relrowsecurity AS "isEnabled",
           c.relforcerowsecurity AS "isForced",
           (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS "policies"
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relkind = 'r'
      AND (c.relname = 'workspace' OR EXISTS (
        SELECT 1 FROM pg_attribute a
        WHERE a.attrelid = c.oid AND a.attname = 'workspace_id' AND NOT a.attisdropped))
    ORDER BY c.relname`);
  return rows;
}

/** The tables among them that row-level security does not fully protect. */
export function unprotected(tables: readonly TableIsolation[]): readonly TableIsolation[] {
  return tables.filter(
    ({ isEnabled, isForced, policies }) => !isEnabled || !isForced || policies === 0,
  );
}
