import { ErrorReports } from './error-reports.js';

/** Locally and in tests: the log is where errors are seen. */
export class LogOnlyErrorReports extends ErrorReports {
  report(): void {
    // Nothing beyond the log line the logger has written already.
  }

  flush(): Promise<void> {
    return Promise.resolve();
  }
}
