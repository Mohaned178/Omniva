import type { ErrorEvent, Exception, StackFrame } from '@sentry/browser';

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const NUMBER = /\d+/g;
const FALLBACK_PATH = '/';

/**
 * A page's path with nothing in it that names a record: its ids and numbers become `:id` and
 * `:n`, and the query and fragment, where a search or a download token may travel, are cut off.
 * Anything that is not a web address gives the front page.
 */
export function pathOnly(address: string | undefined, base = 'http://omniva.invalid'): string {
  if (address === undefined) return FALLBACK_PATH;
  try {
    return new URL(address, base).pathname.replace(UUID, ':id').replace(NUMBER, ':n');
  } catch {
    return FALLBACK_PATH;
  }
}

function keptFrame({ filename, function: name, lineno, colno, in_app }: StackFrame): StackFrame {
  return {
    ...(filename !== undefined && { filename: pathOnly(filename) }),
    ...(name !== undefined && { function: name }),
    ...(lineno !== undefined && { lineno }),
    ...(colno !== undefined && { colno }),
    ...(in_app !== undefined && { in_app }),
  };
}

/** The error's kind and stack; its message is dropped, as it can quote what a user typed. */
function keptException({ type, stacktrace }: Exception): Exception {
  return {
    type: type ?? 'Error',
    value: '',
    mechanism: { type: 'generic', handled: false },
    ...(stacktrace?.frames !== undefined && {
      stacktrace: { frames: stacktrace.frames.map(keptFrame) },
    }),
  };
}

/**
 * A browser error event with everything that could hold user content taken out (spec,
 * Operations; ADR 0019), whatever reported it: the message, the request's headers, cookies,
 * query and body, the user, breadcrumbs, extra data, tags and contexts. What stays is the
 * error's kind, its stack, the page's path with its ids replaced, and the deployment's name.
 */
export function scrubbedEvent(event: ErrorEvent): ErrorEvent {
  const { event_id, timestamp, platform, level, environment, release, sdk, request } = event;
  return {
    ...(event_id !== undefined && { event_id }),
    ...(timestamp !== undefined && { timestamp }),
    ...(platform !== undefined && { platform }),
    ...(level !== undefined && { level }),
    ...(environment !== undefined && { environment }),
    ...(release !== undefined && { release }),
    ...(sdk !== undefined && { sdk }),
    type: undefined,
    // With no request integration the event has no address of its own: the page's is used.
    request: { url: pathOnly(request?.url ?? globalThis.location.href) },
    exception: { values: (event.exception?.values ?? []).map(keptException) },
  };
}
