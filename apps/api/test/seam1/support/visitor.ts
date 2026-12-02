import { randomInt, randomUUID } from 'node:crypto';
import { createApiClient, type ApiClient } from '@omniva/api-client';

export interface RawRequest {
  /** Values for the path's `{name}` placeholders. */
  readonly params?: Readonly<Record<string, string>>;
  readonly query?: Readonly<Record<string, string>>;
  readonly body?: unknown;
  /** The body as raw bytes, as an upload sends a file, in place of the JSON `body`. */
  readonly bytes?: Uint8Array | ReadableStream<Uint8Array>;
  /** Headers to send as well, or in place of the Content-Type that `body` or `bytes` imply. */
  readonly headers?: Readonly<Record<string, string>>;
  /** Abandons the request part-way, as a browser does when its tab closes. */
  readonly signal?: AbortSignal;
}

/** A browser identifies itself by its user agent; this one is Firefox on Windows. */
export const VISITORS_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0';

export interface VisitorOptions {
  /** The internet address the visitor's requests come from; by default one of their own. */
  readonly clientAddress?: string;
  /** The browser's user agent; by default Firefox on Windows. */
  readonly userAgent?: string;
}

/**
 * Someone using Omniva from the web app, as a browser would: their cookies are kept between
 * requests and every request carries the web app's Origin header. Each visitor comes from an
 * internet address of their own, which the proxy in front of the API reports, so limits per
 * address apply to them alone.
 */
export class Visitor {
  readonly api: ApiClient;
  readonly clientAddress: string;
  private readonly userAgent: string;
  private readonly cookies = new Map<string, string>();
  private lastSetCookies: readonly string[] = [];

  constructor(
    private readonly apiUrl: string,
    private origin: string,
    options: VisitorOptions = {},
  ) {
    this.clientAddress = options.clientAddress ?? randomClientAddress();
    this.userAgent = options.userAgent ?? VISITORS_USER_AGENT;
    this.api = createApiClient(apiUrl, { fetch: (request) => this.send(request) });
  }

  /** The same browser in a new tab of a private window: no cookies, the same address. */
  withoutCookies(): Visitor {
    return new Visitor(this.apiUrl, this.origin, {
      clientAddress: this.clientAddress,
      userAgent: this.userAgent,
    });
  }

  /** From now on the browser is on another site, still holding its Omniva cookies. */
  browseTo(origin: string): void {
    this.origin = origin;
  }

  /**
   * Calls any API path without the typed client. Path parameters come from `params`, and any
   * left out get ids that exist nowhere; the query string from `query`; the JSON body is
   * `body`, or empty where the method takes one; `bytes` are sent as a file's raw body instead.
   */
  async raw(method: string, path: string, request: RawRequest = {}): Promise<Response> {
    const filledPath = path.replace(
      /\{([^}]+)\}/g,
      (_placeholder, name: string) => request.params?.[name] ?? randomUUID(),
    );
    const url = new URL(filledPath, this.apiUrl);
    url.search = new URLSearchParams(request.query).toString();
    const hasBody = method.toLowerCase() !== 'get';
    return this.send(
      new Request(url, {
        method: method.toUpperCase(),
        headers: {
          'Content-Type': request.bytes ? 'application/octet-stream' : 'application/json',
          ...request.headers,
        },
        ...(request.signal && { signal: request.signal }),
        ...(hasBody && { body: request.bytes ?? JSON.stringify(request.body ?? {}) }),
        // A streamed body has no length until it ends, so it goes out in chunks.
        ...(request.bytes instanceof ReadableStream && { duplex: 'half' }),
      }),
    );
  }

  /**
   * Opens a link the API gave, as the browser does when it shows or saves a file: a GET with
   * the browser's cookies and no Origin. The link names the API's public address, which in
   * tests is reached at the harness's own.
   */
  async follow(link: string): Promise<Response> {
    const given = new URL(link);
    const url = new URL(`${given.pathname}${given.search}`, this.apiUrl);
    const headers = this.browserHeaders();
    if (this.cookies.size > 0) headers.set('Cookie', this.cookieHeader());
    return fetch(url, { headers });
  }

  /** The raw Set-Cookie headers of the most recent response that set any. */
  get setCookieHeaders(): readonly string[] {
    return this.lastSetCookies;
  }

  get hasCookies(): boolean {
    return this.cookies.size > 0;
  }

  private async send(request: Request): Promise<Response> {
    const headers = new Headers(request.headers);
    for (const [name, value] of this.browserHeaders()) headers.set(name, value);
    headers.set('Origin', this.origin);
    if (this.cookies.size > 0) headers.set('Cookie', this.cookieHeader());

    const response = await fetch(new Request(request, { headers }));
    this.keepCookies(response.headers.getSetCookie());
    return response;
  }

  private browserHeaders(): Headers {
    return new Headers({ 'User-Agent': this.userAgent, 'X-Forwarded-For': this.clientAddress });
  }

  private cookieHeader(): string {
    return [...this.cookies].map(([name, value]) => `${name}=${value}`).join('; ');
  }

  private keepCookies(setCookies: readonly string[]): void {
    if (setCookies.length === 0) return;
    this.lastSetCookies = setCookies;
    for (const header of setCookies) {
      const [pair = '', ...attributes] = header.split(';');
      const separator = pair.indexOf('=');
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const isRemoval =
        value === '' || attributes.some((attribute) => /^\s*max-age=0\s*$/i.test(attribute));
      if (isRemoval) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }
}

/** An address in a range kept for documentation (RFC 5737), never a real client's. */
function randomClientAddress(): string {
  return `198.51.${String(randomInt(0, 256))}.${String(randomInt(1, 255))}`;
}
