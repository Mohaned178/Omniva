import type { LoggerService } from '@nestjs/common';

/** Keeps every line Omniva logs, at every level, so a test can read what its logs would hold. */
export class RecordingLogger implements LoggerService {
  private readonly lines: string[] = [];

  log(...parts: unknown[]): void {
    this.keep(parts);
  }
  error(...parts: unknown[]): void {
    this.keep(parts);
  }
  warn(...parts: unknown[]): void {
    this.keep(parts);
  }
  debug(...parts: unknown[]): void {
    this.keep(parts);
  }
  verbose(...parts: unknown[]): void {
    this.keep(parts);
  }
  fatal(...parts: unknown[]): void {
    this.keep(parts);
  }

  /** Every line so far, each with whatever came with it, such as a stack. */
  all(): readonly string[] {
    return this.lines;
  }

  private keep(parts: readonly unknown[]): void {
    this.lines.push(
      parts.map((part) => (typeof part === 'string' ? part : JSON.stringify(part))).join(' '),
    );
  }
}
