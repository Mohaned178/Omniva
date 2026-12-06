import type { RecordedProductEvent } from '@omniva/domain-rules';
import type { PublicPage } from '@omniva/schemas';
import pg from 'pg';

/**
 * The role the measurement report reads as: it can see the Product events and the page-view
 * counts and nothing else, so the report cannot reach a record, a user or a workspace.
 */
const MEASUREMENT_ROLE = 'omniva_measurement';

/** How often one public page was viewed on one day. */
export interface PageViewCount {
  readonly day: string;
  readonly page: PublicPage;
  readonly views: number;
}

/** Everything Omniva measures (spec, Measurement), as the measurement report reads it. */
export interface Measurements {
  readonly events: readonly RecordedProductEvent[];
  readonly pageViews: readonly PageViewCount[];
}

/** Reads the measurements as the measurement role, in one snapshot. */
export async function readMeasurements(databaseUrl: string): Promise<Measurements> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    await client.query(`SET LOCAL ROLE ${MEASUREMENT_ROLE}`);
    // Times are kept in UTC without a zone; naming the zone reads them back as the same instant.
    const events = await client.query<RecordedProductEvent>(
      `SELECT name, occurred_at AT TIME ZONE 'UTC' AS "occurredAt", user_id AS "userId",
              record_id AS "recordId", other_record_id AS "otherRecordId", detail
       FROM product_event ORDER BY occurred_at`,
    );
    const pageViews = await client.query<PageViewCount>(
      `SELECT to_char(day, 'YYYY-MM-DD') AS day, page, views FROM page_view_day ORDER BY day, page`,
    );
    await client.query('COMMIT');
    return { events: events.rows, pageViews: pageViews.rows };
  } finally {
    await client.end();
  }
}
