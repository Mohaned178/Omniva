/**
 * One error worth an operator's look, as Omniva logged it: its message, which carries ids and
 * technical detail only (CODING_STANDARDS §7), the part of Omniva it came from, and its stack.
 */
export interface ErrorReport {
  readonly message: string;
  readonly context?: string | undefined;
  readonly stack?: string | undefined;
}

/** Sends errors on to where operators watch them: Sentry's EU region in a deployment. */
export abstract class ErrorReports {
  abstract report(report: ErrorReport): void;
  /** Resolves once every report so far has been sent, or given up on. */
  abstract flush(): Promise<void>;
}

/** Locally and in tests: the log is where errors are seen. */
export class LogOnlyErrorReports extends ErrorReports {
  report(): void {
    // Nothing beyond the log line the logger has written already.
  }

  flush(): Promise<void> {
    return Promise.resolve();
  }
}
