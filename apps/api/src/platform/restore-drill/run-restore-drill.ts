import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { z } from 'zod';
import { LoggedOperationalAlerts } from '../alerts/logged-operational-alerts.js';
import { SentryDsnSchema } from '../config/app-config.js';
import { SystemClock } from '../clock/system-clock.js';
import { omnivaLoggerFor } from '../logging/logger-for.js';
import { NeonDatabaseBranches } from './neon-database-branches.js';
import { restoreDrill } from './restore-drill.js';

const MS_PER_HOUR = 3_600_000;
/** How long ago the drill restores to by default: recent, yet a real point in the past. */
const DEFAULT_HOURS_AGO = 1;
/** The furthest back it may go: inside Neon's shortest history window, the free plan's. */
const MOST_HOURS_AGO = 6;
/** Sentry's cron monitor for the drill: it alerts when a month passes with no drill. */
const MONITOR = {
  slug: 'restore-drill',
  schedule: { type: 'crontab', value: '0 4 1 * *' },
  maxRuntimeMinutes: 30,
  checkinMarginMinutes: 120,
} as const;

/** What the monthly workflow gives the drill, every secret from its managed secrets store. */
const DrillEnvironmentSchema = z.object({
  /** The live database, read only for counts, by a role that row-level security does not filter. */
  DATABASE_URL: z.url(),
  NEON_API_KEY: z.string().min(1),
  NEON_PROJECT_ID: z.string().min(1),
  NEON_DATABASE_NAME: z.string().min(1),
  NEON_ROLE_NAME: z.string().min(1),
  /** How long ago to restore to; well inside every Neon plan's history window. */
  RESTORE_DRILL_HOURS_AGO: z.coerce
    .number()
    .positive()
    .max(MOST_HOURS_AGO)
    .default(DEFAULT_HOURS_AGO),
  SENTRY_DSN: SentryDsnSchema.optional(),
  SENTRY_ENVIRONMENT: z.string().min(1).default('production'),
});

/**
 * Runs the Restore drill once, as the monthly workflow does (spec, Operations): logs each check,
 * alerts on a failure, checks in with Sentry's cron monitor, and exits non-zero if it failed.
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
  const monitorConfig = {
    schedule: MONITOR.schedule,
    maxRuntime: MONITOR.maxRuntimeMinutes,
    checkinMargin: MONITOR.checkinMarginMinutes,
  };
  const started =
    dsn === undefined
      ? undefined
      : Sentry.captureCheckIn({ monitorSlug: MONITOR.slug, status: 'in_progress' }, monitorConfig);
  const outcome = await restoreDrill({
    production: environment.DATABASE_URL,
    branches: new NeonDatabaseBranches({
      apiKey: environment.NEON_API_KEY,
      projectId: environment.NEON_PROJECT_ID,
      databaseName: environment.NEON_DATABASE_NAME,
      roleName: environment.NEON_ROLE_NAME,
    }),
    restoreTo: new Date(
      new SystemClock().now().getTime() - environment.RESTORE_DRILL_HOURS_AGO * MS_PER_HOUR,
    ),
    alerts: new LoggedOperationalAlerts(),
  });
  for (const { name, passed, detail } of outcome.checks) {
    logger.log(`${name}: ${passed ? 'passed' : 'FAILED'} (${detail})`);
  }
  if (started !== undefined) {
    Sentry.captureCheckIn(
      { checkInId: started, monitorSlug: MONITOR.slug, status: outcome.passed ? 'ok' : 'error' },
      monitorConfig,
    );
  }
  await reports.flush();
  process.exitCode = outcome.passed ? 0 : 1;
}

await main();
