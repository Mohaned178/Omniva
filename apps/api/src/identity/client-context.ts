import type { Request } from 'express';
import { describeDevice } from './device-description.js';
import { requestHeaders } from './signed-in-request.js';

/** Who is asking, as far as Identity needs to know: the request and where it comes from. */
export interface ClientContext {
  /** The request's headers in the Fetch API form Better Auth reads, cookies included. */
  readonly headers: Headers;
  /** The client's internet address, past the proxies in front of the API (configureApi). */
  readonly clientAddress: string;
  /** The Device it comes from, such as "Firefox on Windows". */
  readonly device: string;
}

/** No address at all only happens when the connection is already gone. */
const UNKNOWN_ADDRESS = 'unknown';

export function clientContextOf(request: Request): ClientContext {
  return {
    headers: requestHeaders(request),
    clientAddress: request.ip ?? UNKNOWN_ADDRESS,
    device: describeDevice(request.headers['user-agent']),
  };
}
