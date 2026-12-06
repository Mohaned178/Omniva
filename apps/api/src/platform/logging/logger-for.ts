import type { AppConfig } from '../config/app-config.js';
import { LogOnlyErrorReports } from './error-reports.js';
import { OmnivaLogger } from './omniva-logger.js';
import { SentryErrorReports } from './sentry-error-reports.js';

/** The logger a process starts with: errors go to Sentry wherever it is configured. */
export function omnivaLoggerFor(config: AppConfig): OmnivaLogger {
  const { errorReports } = config;
  return new OmnivaLogger(
    errorReports === undefined ? new LogOnlyErrorReports() : new SentryErrorReports(errorReports),
  );
}
