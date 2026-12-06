import type { ErrorEvent } from '@sentry/core';

/** What may stay of the event's contexts: the runtime and the operating system. */
const KEPT_CONTEXTS = ['runtime', 'os'] as const;

/**
 * An error event with everything that could hold user content taken out (spec, D6), whatever
 * reported it: the request with its body, cookies, headers and query, the user, breadcrumbs of
 * what led up to it, extra data, and the host's name. What stays is Omniva's own message, which
 * carries ids and technical detail only, the stack, and the runtime.
 */
export function scrubbedEvent(event: ErrorEvent): ErrorEvent {
  const {
    request: _request,
    user: _user,
    breadcrumbs: _breadcrumbs,
    extra: _extra,
    server_name: _serverName,
    contexts,
    ...kept
  } = event;
  return {
    ...kept,
    contexts: Object.fromEntries(
      KEPT_CONTEXTS.flatMap((name) => {
        const context = contexts?.[name];
        return context === undefined ? [] : [[name, context]];
      }),
    ),
  };
}
