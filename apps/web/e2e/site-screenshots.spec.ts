import { expect, test, type Page } from '@playwright/test';
import { openAppLink } from './support/app-nav';
import { dayFromToday } from './support/days';
import { comingUp, decisionCard } from './support/overview';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { signUpAndEnterApp } from './support/session';

/**
 * Takes the pictures of the app that the public Features and How it works pages show. It runs
 * only when SITE_SCREENSHOT_DIR names the folder to fill (apps/web/public/screenshots), so CI
 * and the usual runs skip it. Every name, figure and date here is invented.
 */
const DIR = process.env['SITE_SCREENSHOT_DIR'];

async function seedInventedWorkspace(page: Page): Promise<void> {
  const car = await createRecordViaApi(page, {
    typeKey: 'vehicle',
    title: 'Family car',
    fields: { serviceDueOn: dayFromToday(9) },
  });
  const insurance = await createRecordViaApi(page, {
    typeKey: 'insurance_policy',
    title: 'Car insurance',
    fields: { cost: 41200, currency: 'EUR', renewsOn: dayFromToday(34) },
    recurrence: { rule: 'FREQ=YEARLY', isAutoRenewing: true },
  });
  await linkViaApi(page, { from: insurance, to: car, relationship: 'covers' });
  await createRecordViaApi(page, {
    typeKey: 'passport',
    title: 'Passport',
    fields: { expiresOn: dayFromToday(21) },
  });
  await createRecordViaApi(page, {
    typeKey: 'subscription',
    title: 'Netflix',
    fields: { cost: 1299, currency: 'EUR', renewsOn: dayFromToday(3) },
    recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
  });
  await createRecordViaApi(page, {
    typeKey: 'subscription',
    title: 'Gym membership',
    fields: { cost: 3900, currency: 'EUR', renewsOn: dayFromToday(12) },
    recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
  });
  await createRecordViaApi(page, {
    typeKey: 'warranty_document',
    title: 'Dishwasher warranty',
    fields: { product: 'Dishwasher', expiresOn: dayFromToday(27) },
  });
}

async function settle(page: Page): Promise<void> {
  const useTimeZone = page.getByRole('button', { name: /^Use / });
  if (await useTimeZone.isVisible()) await useTimeZone.click();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
  });
}

/** The signed-in address is a random one: paint over the account block so no address is shown. */
async function takePicture(page: Page, name: string): Promise<void> {
  const account = page.locator('aside p').filter({ hasText: 'Signed in as' });
  await page.screenshot({
    path: `${DIR}/${name}.png`,
    mask: [account],
    maskColor: '#fbf7ee',
  });
}

test.describe('Pictures of the app for the public website', () => {
  test.skip(DIR === undefined, 'Pictures are taken only on request');

  test('the Overview and the Calendar, with invented data', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signUpAndEnterApp(page);
    await seedInventedWorkspace(page);

    await page.goto('/app');
    await settle(page);
    await expect(decisionCard(page)).toBeVisible();
    await expect(comingUp(page)).toBeVisible();
    await settle(page);
    await takePicture(page, 'overview');

    await openAppLink(page, 'Calendar', { exact: true });
    await expect(page.getByText('Loading')).toHaveCount(0);
    await expect(page.getByText('Netflix').first()).toBeVisible();
    await settle(page);
    await takePicture(page, 'calendar');
  });
});
