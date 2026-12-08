import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { addInArea } from './support/area';
import { openAppLink } from './support/app-nav';
import { dayFromToday } from './support/overview';
import { signUpAndEnterApp } from './support/session';

const AREA = 'Subscriptions & Services';

/** A subscription, with whatever the journey wants it to hold. */
async function addSubscription(
  page: Page,
  name: string,
  { cost, renewsIn }: { cost?: string; renewsIn?: number },
): Promise<void> {
  await openAppLink(page, AREA);
  await addInArea(page, 'Add a subscription');
  await page.getByLabel('Name').fill(name);
  if (cost !== undefined) {
    await page.getByLabel('Cost').fill(cost);
    await page.getByLabel('Currency').fill('EUR');
  }
  if (renewsIn !== undefined) {
    await page.getByLabel('Renews on').fill(dayFromToday(renewsIn));
    await page.getByLabel('How often it renews').selectOption({ label: 'every month' });
  }
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

function allSubscriptions(page: Page) {
  return page.getByRole('region', { name: 'All subscriptions' });
}

test.describe('an area list', () => {
  test('a user sees each subscription with its next date, price per cycle and reminder, narrows them, and finds the archived ones', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, AREA);
    // Nothing yet: the area says what goes here and offers one way to start.
    await expect(page.getByText('Nothing here yet.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Show archived' })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await addSubscription(page, 'Spotify', { cost: '17.99', renewsIn: 30 });
    await addSubscription(page, 'Gym membership', { cost: '39', renewsIn: 2 });
    await addSubscription(page, 'The Guardian', {});
    await openAppLink(page, AREA);

    // The head: the area's full name, how many, and the New… button.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(AREA);
    await expect(page.getByText('3 subscriptions')).toBeVisible();
    await expect(page.getByRole('button', { name: 'New…', exact: true })).toBeVisible();

    // Rows come by next date, undated last, each with what matters in words.
    const rows = allSubscriptions(page).getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('Gym membership');
    await expect(rows.nth(0)).toContainText('€39 every month');
    await expect(rows.nth(0)).toContainText('No reminder');
    await expect(rows.nth(0)).toContainText('in 2 days');
    await expect(rows.nth(0)).toContainText('Soon');
    await expect(rows.nth(1)).toContainText('Spotify');
    await expect(rows.nth(1)).toContainText('€17.99 every month');
    await expect(rows.nth(1)).toContainText('Later');
    await expect(rows.nth(2)).toContainText('The Guardian');
    await expect(rows.nth(2)).toContainText('No renewal date yet');

    // The summary points at the next renewal, with money as expected.
    // Gym is what Decide soon asks about, so Next renewal is the one after it.
    const next = page.getByRole('region', { name: /^Spotify, / });
    await expect(next).toContainText('Next renewal');
    await expect(next).toContainText('€17.99 expected');
    const decide = page.getByRole('region', { name: 'Gym membership: keep or cancel?' });
    await expect(decide.getByRole('link', { name: 'Answer now' })).toHaveAttribute('href', '/app');
    await expectNoAccessibilityViolations(page);

    // The filter narrows as you type.
    await page.getByLabel('Filter subscriptions').fill('spot');
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText('Spotify');
    await page.getByLabel('Filter subscriptions').fill('zzz');
    await expect(page.getByText('Nothing matches “zzz”.')).toBeVisible();
    await page.getByLabel('Filter subscriptions').fill('');
    await expect(rows).toHaveCount(3);

    // A row leads to its record; archiving it moves it to Archived, with a count in the head.
    await rows.nth(2).getByRole('link').click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('The Guardian');
    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    await openAppLink(page, AREA);
    await expect(page.getByText('2 subscriptions')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Archived (1)', exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'Show archived (1)' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Archived');
    await expect(page.getByRole('link', { name: 'The Guardian' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('link', { name: `Back to ${AREA}` }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(AREA);
  });

  test('a subscription being cancelled shows as ending, with the day it ends', async ({ page }) => {
    await signUpAndEnterApp(page);
    await addSubscription(page, 'iCloud+', { cost: '12', renewsIn: 60 });
    await addSubscription(page, 'The Guardian', {});
    await addSubscription(page, 'Adobe Creative Cloud', { cost: '24', renewsIn: 40 });
    await page
      .getByRole('region', { name: 'Cancel this' })
      .getByRole('button', { name: 'Start cancelling' })
      .click();
    await expect(page.getByText('Subscription · Ending')).toBeVisible();

    await openAppLink(page, AREA);
    // Going-on subscriptions come first by date, then the one being cancelled, then the undated.
    const rows = allSubscriptions(page).getByRole('listitem');
    await expect(rows).toHaveCount(3);
    await expect(rows.nth(0)).toContainText('iCloud+');
    // The tile shows the title's first letter as typed.
    await expect(rows.nth(0).locator('[data-slot="area-tile"]')).toHaveText('i');
    await expect(rows.nth(2)).toContainText('The Guardian');
    const row = rows.nth(1);
    await expect(row).toContainText('€24 every month · cancellation started');
    await expect(row).toContainText('ends ');
    await expect(row.getByText('Ending', { exact: true })).toBeVisible();
    // Ending is not a renewal to look forward to: the next renewal is iCloud+.
    await expect(page.getByRole('region', { name: /^iCloud\+, / })).toContainText('Next renewal');
  });
});

test.describe('the area lists of other areas', () => {
  test('People list Me first, and Documents keep their smart views beside the New… menu', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Social & Relationships');
    await addInArea(page, 'Add a person');
    await page.getByLabel('Name').fill('Ana');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ana');
    await openAppLink(page, 'Social & Relationships');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Social & Relationships');
    const people = page.getByRole('region', { name: 'All people' }).getByRole('listitem');
    await expect(people).toHaveCount(2);
    await expect(people.first()).toContainText('Me');
    await expect(people.last()).toContainText('Ana');
    await expectNoAccessibilityViolations(page);

    await openAppLink(page, 'Documents & Files');
    await addInArea(page, 'Add a passport');
    await page.getByLabel('Name').fill('My passport');
    await page.getByLabel('Expires on').fill(dayFromToday(30));
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('My passport');
    await openAppLink(page, 'Documents & Files');
    const views = page.getByRole('group', { name: 'Smart views' });
    await expect(views.getByRole('button', { name: 'All' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await views.getByRole('button', { name: 'Expiring soon' }).click();
    await expect(views.getByRole('button', { name: 'Expiring soon' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const row = page.getByRole('region', { name: 'All documents' }).getByRole('listitem');
    await expect(row).toContainText('My passport');
    await expect(row).toContainText('Later');
    await expectNoAccessibilityViolations(page);
  });
});
