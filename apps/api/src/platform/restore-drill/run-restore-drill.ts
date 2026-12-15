import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { z } from 'zod';
import { LoggedOperationalAlerts } from '../alerts/logged-operational-alerts.js';
import { SentryDsnSchema } from '../config/app-config.js';
import { omnivaLoggerFor } from '../logging/logger-for.js';
import { PreparedRestoredBackups } from './prepared-restored-backups.js';
import { restoreDrill } from './restore-drill.js';

/**
 * What `deploy/restore-drill.sh` gives the checks, in the API image it starts on the server.
 * Nothing here can reach production: the database is the throwaway one it just restored into.
 */
const DrillEnvironmentSchema = z.object({
  /** The throwaway PostgreSQL the newest backup was restored into, as its owner. */
  RESTORED_DATABASE_URL: z.url(),
  /** The decrypted manifest of that backup. */
  BACKUP_MANIFEST_FILE: z.string().min(1),
  SENTRY_DSN: SentryDsnSchema.optional(),
  SENTRY_ENVIRONMENT: z.string().min(1).default('production'),
});

/**
 * Checks a restored backup once (spec, Operations): logs each check by name and count, raises
 * the `restore-drill.failed` alert (an error that reaches Sentry) on a failure, and exits
 * non-zero (1) so the script and the monthly workflow fail too. A check that could not run at
 * all, for example a setting that is missing, exits 2, so the script alerts in its place. Sentry's free plan has one cron
 * monitor, and the nightly backup holds it, so the drill sends no check-in.
 */
async function main(): Promise<void> {
  const environment = DrillEnvironmentSchema.parse(process.env);
  const dsn = environment.SENTRY_DSN;
  const { logger: omnivaLogger, reports } = omnivaLoggerFor(
    dsn === undefined
      ? undefined
      : { dsn, environment: environment.SENTRY_ENVIRONMENT, release: undefined },
  );
  Logger.overrideLogger(omnivaLogger);
  const logger = new Logger('RestoreDrill');
  const outcome = await restoreDrill({
    restores: new PreparedRestoredBackups(
      environment.RESTORED_DATABASE_URL,
      environment.BACKUP_MANIFEST_FILE,
    ),
    alerts: new LoggedOperationalAlerts(),
  });
  for (const { name, passed, detail } of outcome.checks) {
    logger.log(`${name}: ${passed ? 'passed' : 'FAILED'} (${detail})`);
  }
  await reports.flush();
  process.exitCode = outcome.passed ? 0 : 1;
}

await main().catch((error: unknown) => {
  // Only the kind of error: its message could hold the address of the database.
  console.error(
    `The restore drill could not run: ${error instanceof Error ? error.name : 'unknown error'}`,
  );
  process.exitCode = 2;
});
