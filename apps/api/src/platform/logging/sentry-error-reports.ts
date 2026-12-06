import * as Sentry from '@sentry/node';
import type { NodeOptions } from '@sentry/node';
import { ErrorReports, type ErrorReport } from './error-reports.js';
import { scrubbedEvent } from './scrubbed-event.js';

/** How long the process waits for reports to go out, as it stops or a test reads them. */
const FLUSH_TIMEOUT_MS = 2000;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const NUMBER = /\b\d+\b/g;
/** Where an error that names no part of Omniva is grouped. */
const NO_CONTEXT = 'Omniva';

export interface SentryOptions {
  /** A DSN of Sentry's EU region, which the configuration insists on (ADR 0017). */
  readonly dsn: string;
  /** Which deployment reports, such as `staging` or `production`. */
  readonly environment: string;
  /** The commit the deployment runs, so an error is tied to the code that made it. */
  readonly release: string | undefined;
  /** How reports are sent; Sentry's own HTTP transport unless a test records them instead. */
  readonly transport?: NodeOptions['transport'];
}

/**
 * Reports errors to Sentry's EU region (spec, D6; ADR 0017), scrubbed of user content: Sentry
 * gathers nothing on its own (no integrations, no request data, no breadcrumbs), only what
 * Omniva's own content-free log lines report, and every event is scrubbed again before it goes.
 */
export class SentryErrorReports extends ErrorReports {
  constructor({ dsn, environment, release, transport }: SentryOptions) {
    super();
    Sentry.init({
      dsn,
      environment,
      ...(release !== undefined && { release }),
      ...(transport !== undefined && { transport }),
      defaultIntegrations: false,
      integrations: [],
      // Collects nothing about users, cookies, headers, bodies or queries, whatever reports.
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        graphQL: { document: false, variables: false },
        genAI: { inputs: false, outputs: false },
      },
      includeLocalVariables: false,
      beforeBreadcrumb: () => null,
      beforeSend: scrubbedEvent,
    });
  }

  report({ message, context = NO_CONTEXT, stack }: ErrorReport): void {
    const error = new Error(message);
    error.name = context;
    if (stack !== undefined) error.stack = `${context}: ${message}\n${stack}`;
    // Ids and counts differ from one report to the next; the same kind of error is one issue.
    Sentry.captureException(error, {
      fingerprint: [context, message.replace(UUID, '<id>').replace(NUMBER, '<n>')],
      tags: { context },
    });
  }

  async flush(): Promise<void> {
    await Sentry.flush(FLUSH_TIMEOUT_MS);
  }
}
