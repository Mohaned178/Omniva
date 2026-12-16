import { expect, test, type Page } from '@playwright/test';
import { createRecordViaApi } from './support/records-api';
import { signUpAndEnterApp } from './support/session';

/** Sentry's EU region, where Omniva's browsers report errors (ADR 0017). */
const EU_DSN = 'https://public@o1.ingest.de.sentry.io/1';
const SENTRY_ENVELOPES = '**://*.ingest.de.sentry.io/**';
const TITLE = 'Zephyrine heirloom clock';
const REGISTRATION = 'QX-90817-ZED';

/** Answers as the real server does when a DSN is set, and keeps what the browser sends Sentry. */
async function withSentryDsn(page: Page): Promise<string[]> {
  const envelopes: string[] = [];
  await page.route('**/error-report-settings', (route) =>
    route.fulfill({ json: { dsn: EU_DSN, environment: 'test', release: 'abc123' } }),
  );
  await page.route(SENTRY_ENVELOPES, (route) => {
    const request = route.request();
    if (request.method() === 'POST') envelopes.push(request.postData() ?? '');
    return route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' },
      json: {},
    });
  });
  return envelopes;
}

test.describe('error reports from the browser', () => {
  test('carry the error’s kind, stack and page path, and nothing a record holds', async ({
    page,
  }) => {
    const envelopes = await withSentryDsn(page);
    await signUpAndEnterApp(page);
    const recordId = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: TITLE,
      fields: { registrationNumber: REGISTRATION },
    });
    await page.goto(`/app/records/${recordId}?q=${TITLE}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(TITLE);

    // The reporter starts once the page has asked the server for its settings, so keep
    // failing until a report goes out.
    await expect
      .poll(async () => {
        await page.evaluate(
          ({ title, registration }) => {
            setTimeout(() => {
              throw new TypeError(`Could not save ${title} ${registration}`);
            });
          },
          { title: TITLE, registration: REGISTRATION },
        );
        await page.waitForTimeout(300);
        return envelopes.length > 0;
      })
      .toBe(true);

    const sent = envelopes.join('\n');
    expect(sent).toContain('TypeError');
    expect(sent).toContain('/app/records/:id');
    for (const content of [TITLE, REGISTRATION, recordId, 'heirloom']) {
      expect(sent).not.toContain(content);
    }
    expect(sent).not.toMatch(/"(user|breadcrumbs|cookies|headers|query_string)"/);
  });

  test('are not started where the server has no Sentry DSN', async ({ page }) => {
    const sentry: string[] = [];
    page.on('request', (request) => {
      const host = new URL(request.url()).hostname;
      if (host === 'sentry.io' || host.endsWith('.sentry.io')) sentry.push(request.url());
    });
    const settings = page.waitForResponse('**/error-report-settings');

    await page.goto('/');
    const response = await settings;
    await page.evaluate(() => {
      setTimeout(() => {
        throw new Error('nobody is listening');
      });
    });
    await page.waitForTimeout(500);

    expect(await response.json()).toEqual({});
    expect(sentry).toEqual([]);
  });
});
