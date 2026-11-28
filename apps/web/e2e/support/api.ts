/**
 * Where the journeys' API runs, and the signing key it trusts for the mail provider's email
 * events (playwright.config.ts). A test-only value, as the API under test uses no real provider.
 */
export const API_PORT = '4100';
export const API_URL = `http://localhost:${API_PORT}`;
export const EMAIL_EVENTS_SIGNING_KEY = 'seam3-email-events-signing-key-not-a-secret';
