import type { SentryConfig } from '../config/app-config.js';
import type { ErrorReports } from './error-reports.js';
import { LogOnlyErrorReports } from './log-only-error-reports.js';
import { OmnivaLogger } from './omniva-logger.js';
import { SentryErrorReports } from './sentry-error-reports.js';

/** The logger a process starts with, and where its errors go: Sentry wherever it is configured. */
export function omnivaLoggerFor(sentry: SentryConfig | undefined): {
  readonly logger: OmnivaLogger;
  readonly reports: ErrorReports;
} {
  const reports = sentry === undefined ? new LogOnlyErrorReports() : new SentryErrorReports(sentry);
  return { logger: new OmnivaLogger(reports), reports };
}
