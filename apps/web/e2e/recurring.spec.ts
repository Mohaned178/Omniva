import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

const MILLISECONDS_PER_DAY = 86_400_000;

/** A calendar date this many days from now, so a renewal is always ahead whenever this runs. */
function dayFromNow(days: number): string {
  return new Date(Date.now() + days * MILLISECONDS_PER_DAY).toISOString().slice(0, 10);
}

async function chooseMainCurrency(page: Page, currency: string): Promise<void> {
  await page.getByRole('link', { name: 'Settings' }).click();
  await page.getByLabel('Main currency').selectOption(currency);
  await page.getByRole('button', { name: 'Save settings' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();
}

async function addFromChecklist(page: Page, services: readonly string[]): Promise<void> {
  await page.getByText('Choose from the checklist').click();
  for (const service of services) {
    await page.getByRole('checkbox', { name: service, exact: true }).check();
  }
  await page.getByRole('button', { name: 'Add selected' }).click();
}

test.describe('Recurring', () => {
  test('renewal season and the All recurring view', async ({ page }) => {
    await signUpAndEnterApp(page);
    await chooseMainCurrency(page, 'EUR');

    await page.getByRole('link', { name: 'Recurring', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recurring');
    await expect(page.getByText('Nothing recurring yet.')).toBeVisible();

    // The checklist adds names only: no price, so nothing is counted yet and Omniva says so.
    await addFromChecklist(page, ['Netflix', 'Spotify']);
    await expect(page.getByRole('status').filter({ hasText: 'Added:' })).toContainText(
      'Netflix and Spotify',
    );
    const timeline = page.getByRole('region', { name: 'Renewals' });
    await expect(timeline.getByText(/Not counted yet: add a price/)).toHaveCount(2);
    const totals = page.getByRole('region', { name: 'Totals' });
    await expect(totals).toContainText('2 commitments are left out');

    // Netflix gets a price, a monthly cycle with its next renewal, and how to cancel it.
    await timeline.getByRole('link', { name: 'Netflix' }).click();
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByLabel('Cost').fill('12.99');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('How to cancel').fill('Account, then Membership, then Cancel');
    await page.getByLabel('Renews on').fill(dayFromNow(10));
    await page.getByLabel('How often it renews').selectOption({ label: 'every month' });
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Netflix');

    // A yearly insurance policy, through its own Type form.
    await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
    await page.getByRole('link', { name: 'Add an insurance policy' }).click();
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Cost').fill('240');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('Renews on').fill(dayFromNow(100));
    await page.getByLabel('How often it renews').selectOption({ label: 'every year' });
    await expect(
      page.getByText('Does this insurance cover you or someone in your People?'),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');

    // Both are counted: 12.99 a month and 240 a year come to 32.99 a month and 395.88 a year.
    await page.getByRole('link', { name: 'Recurring', exact: true }).click();
    await expect(totals).toContainText('Every month');
    await expect(totals).toContainText('€32.99');
    await expect(totals).toContainText('€395.88');
    await expect(totals).toContainText('Counting 2 commitments');
    await expect(totals).toContainText('1 commitment is left out');
    await expect(page.getByRole('region', { name: 'By area' })).toContainText(
      'Subscriptions & Services',
    );
    // Soonest renewal first, and what has no date yet last.
    await expect(timeline.getByRole('listitem')).toHaveText([
      /Netflix.*€12\.99 every month/,
      /Car insurance.*€240\.00 every year/,
      /Spotify.*Not counted yet/,
    ]);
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

    await page.getByRole('link', { name: 'Recurring', exact: true }).click();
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
    await page.getByRole('link', { name: 'Recurring', exact: true }).click();
    await expect(timeline.getByRole('link', { name: 'Netflix' })).toHaveCount(0);
    await expect(totals).toContainText('€20.00');
    await expect(totals).toContainText('€240.00');
    await expect(totals).not.toContainText('€32.99');
    await expectNoAccessibilityViolations(page);
  });

  test('a user can keep a commitment they started cancelling', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Recurring', exact: true }).click();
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
});
