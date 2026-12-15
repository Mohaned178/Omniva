import { createApiClient } from '@omniva/api-client';

/**
 * Where the API lives, inlined at build time. Unset, the web app and the API share one origin
 * (one Caddy in front of both), so the base is empty and a path such as `/v1/health` goes to the
 * same origin the page came from. The generated client's paths already start with `/v1`, so the
 * base never repeats it. Local development sets it in apps/web/.env.development.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

/** The address of the Omniva API, for the few calls the generated client cannot make. */
export { API_URL };

/** The browser's only route to app data (ADR 0019). */
export const api = createApiClient(API_URL);
