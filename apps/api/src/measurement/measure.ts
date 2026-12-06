import { m8Report } from '@omniva/domain-rules';
import { z } from 'zod';
import { SystemClock } from '../platform/clock/system-clock.js';
import { readMeasurements } from './measurements.js';

/** Where the numbers are read from: a database whose role may take on the measurement role. */
const MeasureEnvironmentSchema = z.object({ DATABASE_URL: z.url() });

/**
 * Prints the M8 report and the public website's page views per page (spec, Measurement):
 * shares, counts and dates only, nothing anyone wrote. Run by an operator, read-only.
 */
async function main(): Promise<void> {
  const { DATABASE_URL } = MeasureEnvironmentSchema.parse(process.env);
  const { events, pageViews } = await readMeasurements(DATABASE_URL);
  const viewsByPage: Record<string, number> = {};
  for (const { page, views } of pageViews) viewsByPage[page] = (viewsByPage[page] ?? 0) + views;
  const report = { m8: m8Report(events, new SystemClock().now()), pageViews: viewsByPage };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}

await main();
