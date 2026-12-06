import { ConsoleLogger } from '@nestjs/common';
import type { ErrorReports } from './error-reports.js';

/**
 * Omniva's logger: Nest's own, which writes each line to the process's output for the platform
 * to keep (no longer than 30 days; spec, Operations), and which also sends every error on to
 * the error reports. What is logged carries ids and technical detail only (CODING_STANDARDS §7).
 */
export class OmnivaLogger extends ConsoleLogger {
  constructor(private readonly reports: ErrorReports) {
    super();
  }

  /**
   * Nest passes a logger's context last, after the stack if there is one:
   * `error(message, stack?, context?)`.
   */
  override error(message: unknown, ...optionalParams: unknown[]): void {
    super.error(message, ...optionalParams);
    const [stack, context] =
      optionalParams.length >= 2 ? optionalParams : [undefined, optionalParams[0]];
    this.reports.report({
      message: typeof message === 'string' ? message : 'An error with no message',
      context: typeof context === 'string' ? context : undefined,
      stack: typeof stack === 'string' ? stack : undefined,
    });
  }
}
