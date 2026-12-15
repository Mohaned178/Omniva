import { expect, test, type Page } from '@playwright/test';
import { signUpAndEnterApp, PASSWORD } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';

const CAIRO = 'Africa/Cairo';

/** An instant as the app writes it in a zone: "23 Dec 2026, 23:51". */
function appInstant(iso: string, timeZone: string): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
      timeZone,
    })
      .formatToParts(new Date(iso))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.day} ${parts.month} ${parts.year}, ${parts.hour}:${parts.minute}`;
}

async function chooseCairo(page: Page): Promise<void> {
  await page
    .getByRole('region', { name: 'Your time zone' })
    .getByRole('button', { name: `Use ${CAIRO}` })
    .click();
  await expect(page.getByRole('region', { name: 'Your time zone' })).toBeHidden();
}

test.describe('dates and times in the workspace’s own time zone and the app’s format', () => {
  test.use({ timezoneId: CAIRO });

  test('the Security log and the devices write instants in the workspace zone', async ({
    page,
    browser,
  }, testInfo) => {
    const email = await signUpAndEnterApp(page);
    await chooseCairo(page);

    // A second device signs in, so the first sees when it was last active.
    const other = await browser.newContext({ timezoneId: CAIRO });
    const otherPage = await other.newPage();
    await otherPage.goto('/sign-in');
    await otherPage.getByLabel('Email address').fill(email);
    await otherPage.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await otherPage.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(otherPage).toHaveURL(/\/app$/);
    await other.close();

    await openAppLink(page, 'Settings');
    const security = page.getByRole('region', { name: 'Sign-in and security' });
    const log = security.getByRole('list', { name: 'Security log' });
    const times = log.locator('time');
    await expect(times.first()).toBeVisible();
    for (const time of await times.all()) {
      const iso = (await time.getAttribute('datetime')) ?? '';
      await expect(time).toHaveText(appInstant(iso, CAIRO));
    }

    await expect(security).toContainText(/last active \d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2}/);
    await expect(security).not.toContainText(/\b(AM|PM)\b/);
    await security.screenshot({
      path: `../../docs/design/screenshots/m7/u08/security-${testInfo.project.name}.png`,
    });
  });

  test('the Inbox tooltip writes the capture time in the workspace zone', async ({ page }) => {
    await signUpAndEnterApp(page);
    await chooseCairo(page);
    await page.goto('/app/capture');
    await page.getByLabel('What do you want to remember?').fill('Plumber called');
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const time = page.locator('time[datetime][title]').first();
    const iso = (await time.getAttribute('datetime')) ?? '';
    await expect(time).toHaveAttribute('title', appInstant(iso, CAIRO));
  });

  test('a cost’s days read "23 Dec 2026", never the US order', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.route('**/records/*/cost-of-ownership', (route) =>
      route.fulfill({
        json: {
          mainCurrency: 'EUR',
          recorded: { converted: { minorUnits: 100, currency: 'EUR' }, unconverted: [] },
          projected: { converted: { minorUnits: 100, currency: 'EUR' }, unconverted: [] },
          total: { converted: { minorUnits: 200, currency: 'EUR' }, unconverted: [] },
          isApproximate: true,
          conversions: [
            { from: 'USD', to: 'EUR', rate: 0.9, publishedOn: '2026-12-23', source: 'ECB' },
          ],
          included: [
            {
              recordId: '00000000-0000-4000-8000-000000000002',
              title: 'Insurance',
              kind: 'projected',
              parts: 2,
              total: { converted: { minorUnits: 100, currency: 'EUR' }, unconverted: [] },
            },
          ],
          projectedFrom: '2026-12-23',
          projectedUntil: '2027-12-23',
        },
      }),
    );
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    const cost = page.getByRole('region', { name: 'Costs', exact: true });
    await cost.getByText('How this is worked out').click();
    await expect(cost).toContainText('from 23 Dec 2026 up to 23 Dec 2027');
    await expect(cost).toContainText('published 23 Dec 2026 by ECB');
    await expect(cost).not.toContainText(/[A-Z][a-z]{2} \d{1,2}, \d{4}/);
  });

  test('a month-only renewal reads as a month on Recurring', async ({ page }) => {
    await signUpAndEnterApp(page);
    const money = { minorUnits: 500, currency: 'EUR' };
    const total = { converted: money, unconverted: [] };
    await page.route('**/v1/workspaces/*/recurring', (route) =>
      route.fulfill({
        json: {
          mainCurrency: 'EUR',
          items: [
            {
              recordId: '00000000-0000-4000-8000-000000000001',
              title: 'Gym',
              typeKey: 'subscription',
              homeModule: 'subscriptions',
              lifecycleState: 'active',
              price: money,
              cycle: { frequency: 'monthly', interval: 1 },
              nextRenewalOn: '2037-02-01',
              nextRenewalPrecision: 'month',
              monthly: money,
              yearly: { minorUnits: 6000, currency: 'EUR' },
              isCounted: true,
            },
          ],
          monthly: total,
          yearly: { converted: { minorUnits: 6000, currency: 'EUR' }, unconverted: [] },
          byArea: [{ homeModule: 'subscriptions', monthly: total, yearly: total }],
          isApproximate: false,
          conversions: [],
        },
      }),
    );
    await openAppLink(page, 'Recurring', { exact: true });
    const row = page
      .getByRole('region', { name: 'Renewals' })
      .getByRole('listitem')
      .filter({ hasText: 'Gym' });
    await expect(row).toContainText('(Feb 2037)');
    await expect(row).not.toContainText('1 February');
  });

  test('the signed-out reset page writes the time in the device’s zone and names it', async ({
    page,
  }) => {
    const completesAt = '2026-12-23T21:51:00.000Z';
    await page.route('**/v1/auth/second-factor-reset/confirmation', (route) =>
      route.fulfill({ json: { completesAt } }),
    );
    await page.goto('/second-factor-reset?token=abc');
    await page.getByRole('button', { name: /confirm/i }).click();
    await expect(page.getByRole('status')).toContainText(
      `${appInstant(completesAt, CAIRO)} (${CAIRO})`,
    );
  });
});
