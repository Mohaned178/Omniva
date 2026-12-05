import pg from 'pg';
import { TEST_DATABASE_URL } from './test-environment.js';

/**
 * Runs work on a superuser connection to the test database, for fixtures and catalog checks
 * the application itself can never make: its own connection is subject to row-level security.
 */
export async function withDatabaseAdmin<T>(work: (admin: pg.Client) => Promise<T>): Promise<T> {
  const admin = new pg.Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  try {
    return await work(admin);
  } finally {
    await admin.end();
  }
}

/**
 * The tables of Omniva's own data with any row holding the text anywhere in it, read as a
 * superuser past row-level security: where something deleted could still be lying around.
 */
export async function tablesHolding(text: string): Promise<readonly string[]> {
  return withDatabaseAdmin(async (admin) => {
    const { rows: tables } = await admin.query<{ name: string }>(
      `SELECT table_name AS name FROM information_schema.tables
       WHERE table_schema = 'public' AND table_type = 'BASE TABLE'`,
    );
    const holding: string[] = [];
    for (const { name } of tables) {
      const { rows } = await admin.query<{ isHolding: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM "${name}" AS row WHERE row::text LIKE $1) AS "isHolding"`,
        [`%${text}%`],
      );
      if (rows[0]?.isHolding === true) holding.push(name);
    }
    return holding;
  });
}
