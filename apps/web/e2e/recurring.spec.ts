import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { createRecordViaApi } from './support/records-api';
import { expectItemsWithin, expectNoSidewaysScroll } from './support/layout';
import { keepScreenshot } from './support/screenshot';

async function chooseMainCurrency(page: Page, currency: string): Promise<void> {
  await openAppLink(page, 'Settings');
  await page.getByLabel('Main currency').selectOption(currency);
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();
}

async function addFromChecklist(page: Page, services: readonly string[]): Promise<void> {
  // The checklist is always open, as in Figma: ticking is the only step before Add selected.
  for (const service of services) {
    await page.getByRole('checkbox', { name: service, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Add selected' }).click();
}

test.describe('Recurring', () => {
  test('renewal season and the All recurring view', async ({ page }) => {
    await signUpAndEnterApp(page);
    await chooseMainCurrency(page, 'EUR');

    await openAppLink(page, 'Recurring', { exact: true });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recurring');
    await expect(page.getByText('Nothing recurring yet.')).toBeVisible();

    // The checklist adds names only: no price, so nothing is counted yet and Omniva says so.
    await addFromChecklist(page, ['Netflix', 'Spotify']);
    await expect(page.getByRole('status').filter({ hasText: 'Added:' })).toContainText(
      'Netflix and Spotify',
    );
    const timeline = page.getByRole('region', { name: 'Renewals' });
    await expect(timeline.getByText(/No price yet\. Not counted yet\./)).toHaveCount(2);
    const totals = page.getByRole('region', { name: 'At a glance' });
    await expect(totals).toContainText('2 commitments are left out');
    await expect(totals).toContainText('Counting 0 commitments.');
    // The page never says paid: every amount on it is expected.
    await expect(page.getByRole('main')).not.toContainText(/\bpaid\b/i);

    // Netflix gets a price, a monthly cycle with its next renewal, and how to cancel it.
    await timeline.getByRole('link', { name: 'Netflix' }).click();
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByLabel('Cost').fill('12.99');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('How to cancel').fill('Account, then Membership, then Cancel');
    await page.getByLabel('Next renewal').fill(dayFromToday(10));
    await page.getByRole('radio', { name: 'Month' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Netflix');

    // A yearly insurance policy, through its own Type form.
    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Cost').fill('240');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('Next renewal').fill(dayFromToday(100));
    await page.getByRole('radio', { name: 'Year' }).click();
    await expect(
      page.getByText('Does this insurance cover you or someone in your People?'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');

    // Both are counted: 12.99 a month and 240 a year come to 32.99 a month and 395.88 a year.
    await openAppLink(page, 'Recurring', { exact: true });
    await expect(totals).toContainText('Every month · expected');
    await expect(totals).toContainText('Every year · expected');
    await expect(totals).toContainText('€32.99');
    await expect(totals).toContainText('€395.88');
    await expect(totals).toContainText('Counting 2 commitments');
    await expect(totals).toContainText('1 commitment is left out');
    await expect(page.getByRole('region', { name: 'By area' })).toContainText(
      'Subscriptions: €32.99 a month',
    );
    // Soonest renewal first, and what has no date yet last.
    await expect(timeline.getByRole('listitem')).toHaveText([
      /Netflix.*€12\.99 every month.*Renews.*in \d+ days.*Soon/,
      /Car insurance.*€240 every year.*Renews.*Later/,
      /Spotify.*Not counted yet/,
    ]);
    await expect(page.getByRole('main')).not.toContainText(/\bpaid\b/i);
    await expectNoAccessibilityViolations(page);

    // A price change is recorded and kept in the price history.
    await timeline.getByRole('link', { name: 'Netflix' }).click();
    const history = page.getByRole('region', { name: 'Price history' });
    await expect(history).toContainText('€12.99');
    await history.getByLabel('New price').fill('15.99');
    await history.getByRole('button', { name: 'Save new price' }).click();
    await expect(history.getByRole('listitem')).toHaveText([/€12\.99/, /€15\.99/]);
    await expectNoAccessibilityViolations(page);

    // Cancelling starts a Task and shows the user's own notes; it is not ended until they say so.
    const cancel = page.getByRole('region', { name: 'Cancel this' });
    await cancel.getByRole('button', { name: 'Start cancelling' }).click();
    await expect(cancel).toContainText('Account, then Membership, then Cancel');
    await expect(cancel.getByRole('link', { name: 'Open the task to cancel it' })).toBeVisible();
    await expect(cancel).toContainText('Omniva marks it ended only when you say it has.');
    await expect(page.getByText('Subscription · Ending')).toBeVisible();

    await openAppLink(page, 'Recurring', { exact: true });
    await expect(timeline.getByRole('listitem').filter({ hasText: 'Netflix' })).toContainText(
      'Ending',
    );
    await expect(
      timeline
        .locator('[data-slot="status-pill"]', { hasText: 'Ending' })
        .locator('svg[aria-hidden="true"]'),
    ).toHaveCount(1);

    await timeline.getByRole('link', { name: 'Netflix' }).click();
    await cancel.getByRole('button', { name: 'Yes, it has ended' }).click();
    await expect(cancel).toContainText('This has ended.');

    // Ended, it leaves All recurring and its total drops.
    await openAppLink(page, 'Recurring', { exact: true });
    await expect(timeline.getByRole('link', { name: 'Netflix' })).toHaveCount(0);
    await expect(totals).toContainText(/€20(?![\d.])/);
    await expect(totals).toContainText(/€240(?![\d.])/);
    await expect(totals).not.toContainText('€32.99');
    await expectNoAccessibilityViolations(page);
  });

  test('a renewal date already gone reads Passed in ink, never as a warning', async ({ page }) => {
    await signUpAndEnterApp(page);
    // A renewal that has passed does not last: the worker expires it or rolls it forward within
    // seconds. So the view is given one still waiting to be settled, and the page is what is tested.
    const money = { minorUnits: 500, currency: 'EUR' };
    const total = { converted: money, unconverted: [] };
    await page.route('**/v1/workspaces/*/recurring', (route) =>
      route.fulfill({
        json: {
          mainCurrency: 'EUR',
          items: [
            {
              recordId: '00000000-0000-4000-8000-000000000001',
              title: 'Old magazine',
              typeKey: 'subscription',
              homeModule: 'subscriptions',
              lifecycleState: 'active',
              price: money,
              cycle: { frequency: 'monthly', interval: 1 },
              nextRenewalOn: dayFromToday(-3),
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
      .filter({ hasText: 'Old magazine' });
    const passed = row.locator('[data-slot="status-pill"]', { hasText: 'Passed' });
    await expect(passed).toBeVisible();
    await expect(passed).toHaveClass(/bg-muted/);
    await expect(passed).not.toHaveClass(/warning/);
    await expect(row).not.toContainText('Overdue');
  });

  test('a user can keep a commitment they started cancelling', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Recurring', { exact: true });
    await addFromChecklist(page, ['Spotify']);
    await page
      .getByRole('region', { name: 'Renewals' })
      .getByRole('link', { name: 'Spotify' })
      .click();

    const cancel = page.getByRole('region', { name: 'Cancel this' });
    await cancel.getByRole('button', { name: 'Start cancelling' }).click();
    await expect(cancel).toContainText('You haven’t written down how to cancel.');
    await cancel.getByRole('button', { name: 'Keep it' }).click();

    await expect(cancel.getByRole('button', { name: 'Start cancelling' })).toBeVisible();
    await expect(page.getByText('Subscription · Active')).toBeVisible();
  });

  test('keeps long commitments inside the Renewals card on every screen', async ({ page }) => {
    test.setTimeout(90_000);
    await signUpAndEnterApp(page);
    await chooseMainCurrency(page, 'EUR');
    const names = [
      'Annual household contents and personal possessions insurance with the extended cover',
      'Streaming service family plan with every extra channel and the sports package',
    ];
    for (const [index, title] of names.entries()) {
      await createRecordViaApi(page, {
        typeKey: 'subscription',
        title,
        fields: { cost: 1099, currency: 'EUR', renewsOn: dayFromToday(10 + index) },
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
      });
    }
    await openAppLink(page, 'Recurring', { exact: true });
    const timeline = page.getByRole('region', { name: 'Renewals' });
    await expect(timeline.getByRole('link')).toHaveCount(2);
    await expectNoSidewaysScroll(page);
    await expectItemsWithin(timeline.getByRole('link'), timeline);
  });

  test('keeps a picture of the Recurring page with data', async ({ page }, testInfo) => {
    test.skip(process.env['SCREENSHOT_DIR'] === undefined, 'Pictures are kept only on request');
    test.setTimeout(90_000);
    await signUpAndEnterApp(page);
    await chooseMainCurrency(page, 'EUR');
    const commitments = [
      { title: 'Gym membership', cost: 3900, currency: 'EUR', days: 2, cycle: 'MONTHLY' },
      { title: 'Netflix', cost: 1599, currency: 'EUR', days: 3, cycle: 'MONTHLY' },
      { title: 'Design tool', cost: 1200, currency: 'USD', days: 9, cycle: 'MONTHLY' },
      { title: 'Car insurance', cost: 41200, currency: 'EUR', days: 40, cycle: 'YEARLY' },
    ];
    for (const { title, cost, currency, days, cycle } of commitments) {
      await createRecordViaApi(page, {
        typeKey: 'subscription',
        title,
        fields: { cost, currency, renewsOn: dayFromToday(days) },
        recurrence: { rule: `FREQ=${cycle}`, isAutoRenewing: true },
      });
    }
    await openAppLink(page, 'Recurring', { exact: true });
    await addFromChecklist(page, ['Spotify']);
    await expect(page.getByRole('status').filter({ hasText: 'Added:' })).toBeVisible();
    await keepScreenshot(page, 'recurring', testInfo.project.name);
  });

  test('says the rate behind a converted total calmly: four significant figures and a short date', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await chooseMainCurrency(page, 'EUR');
    await createRecordViaApi(page, {
      typeKey: 'subscription',
      title: 'Design tool',
      fields: { cost: 1200, currency: 'EUR', renewsOn: dayFromToday(5) },
      recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
    });
    // This checks how the page words a conversion, not the rates behind it: the real answer
    // carries one more, so no published rates are needed.
    const recurringEndpoint = '**/v1/workspaces/*/recurring';
    await page.route(recurringEndpoint, async (route) => {
      const response = await route.fetch();
      const view = (await response.json()) as { conversions: unknown[] };
      view.conversions.push({
        from: 'USD',
        to: 'EUR',
        rate: 0.017050298380221655,
        publishedOn: dayFromToday(-1),
        source: 'test-provider',
      });
      await route.fulfill({ response, json: view });
    });
    await openAppLink(page, 'Recurring', { exact: true });

    const conversion = page
      .getByRole('region', { name: 'At a glance' })
      .getByText(/^Converted from USD to EUR/);
    await expect(conversion).toContainText(/at 0\.01705(?!\d)/);
    await expect(conversion).not.toContainText(/[A-Z][a-z]{2} \d{1,2},/);
    await expect(conversion).toContainText(/published \d{1,2} [A-Z][a-z]{2} by test-provider/);
    await keepScreenshot(page, 'recurring-rate', testInfo.project.name);
    await page.unroute(recurringEndpoint);
  });
});
