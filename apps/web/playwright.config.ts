import { defineConfig, devices } from '@playwright/test';
import { API_PORT, API_URL, EMAIL_EVENTS_SIGNING_KEY } from './e2e/support/api';

// Ports apart from local development (web 3000, API 4000), so tests and a dev server can run
// side by side.
const WEB_PORT = '3100';
const WEB_ORIGIN = `http://localhost:${WEB_PORT}`;

/**
 * Seam 3: browser journeys against the production build of the web app, talking to the real
 * API and worker on the local services (PostgreSQL, Redis, Mailpit).
 */
export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: { baseURL: WEB_ORIGIN, trace: 'retain-on-failure' },
  webServer: [
    {
      command: 'pnpm --filter @omniva/api serve',
      url: `${API_URL}/v1/health`,
      // The worker checks for due reminders every second rather than every minute, so a
      // journey sees its reminder without waiting.
      env: {
        API_PORT,
        API_PUBLIC_URL: API_URL,
        WEB_ORIGIN,
        REMINDER_CHECK_INTERVAL_MS: '1000',
        EMAIL_EVENTS_SIGNING_KEY,
        // Every journey signs up and in from this one machine.
        CLIENT_RATE_LIMIT_SCALE: '100',
        // The same machine makes every journey's account; the real cap would stop them by noon.
        SITE_SIGN_UPS_PER_DAY: '1000000',
      },
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
    },
    {
      // The API address is fixed into the build, so the web app is built for these ports.
      command: `pnpm exec next build && pnpm exec next start --port ${WEB_PORT}`,
      url: WEB_ORIGIN,
      // The contact address is read when a page is asked for, so it is a setting of the running
      // server, as it is in a deployed environment.
      env: { NEXT_PUBLIC_API_URL: API_URL, CONTACT_EMAIL: 'privacy@omniva.local' },
      reuseExistingServer: !process.env.CI,
      timeout: 300_000,
    },
  ],
  projects: [
    { name: 'phone', use: { ...devices['Pixel 7'] } },
    { name: 'tablet', use: { ...devices['iPad (gen 7)'], browserName: 'chromium' } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
  ],
});
