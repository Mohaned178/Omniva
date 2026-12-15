'use client';

import { useEffect } from 'react';
import { reportErrors, type ErrorReportSettings } from '@/lib/error-reports/report-errors';

/** Where the server publishes how this deployment reports errors, read when it is asked. */
const SETTINGS_PATH = '/error-report-settings';

/**
 * Starts reporting the browser's errors where the deployment has a Sentry DSN, and does nothing
 * where it has none. The DSN is a setting of the running server, not of the build: one image is
 * built and promoted from staging to production.
 */
export function ErrorReporter() {
  useEffect(() => {
    void (async () => {
      try {
        const response = await fetch(SETTINGS_PATH);
        const settings = (await response.json()) as Partial<ErrorReportSettings>;
        if (settings.dsn !== undefined) await reportErrors({ ...settings, dsn: settings.dsn });
      } catch {
        // Reporting is a courtesy of the browser; it never gets in the page's way.
      }
    })();
  }, []);
  return null;
}
