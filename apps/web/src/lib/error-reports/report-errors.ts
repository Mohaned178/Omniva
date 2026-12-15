import { scrubbedEvent } from './scrubbed-event';

/** Where the browser is told how to report errors, and what the reports say about the deployment. */
export interface ErrorReportSettings {
  readonly dsn: string;
  readonly environment?: string | undefined;
  readonly release?: string | undefined;
}

/**
 * Reports the browser's uncaught errors and unhandled promise rejections to Sentry's EU region,
 * and nothing else: no breadcrumbs, no session replay, no tracing, no user, no request data,
 * and no message (`scrubbedEvent`). The SDK is loaded only here, so a deployment with no DSN
 * never downloads it.
 */
export async function reportErrors({ dsn, environment, release }: ErrorReportSettings) {
  const Sentry = await import('@sentry/browser');
  Sentry.init({
    dsn,
    ...(environment !== undefined && { environment }),
    ...(release !== undefined && { release }),
    defaultIntegrations: false,
    integrations: [Sentry.globalHandlersIntegration()],
    // Collects nothing about users, cookies, headers, bodies or queries, whatever reports.
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
    beforeBreadcrumb: () => null,
    beforeSend: scrubbedEvent,
  });
}
