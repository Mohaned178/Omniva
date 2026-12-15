import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { keepScreenshot } from './support/screenshot';
import { dayFromToday } from './support/days';
import { createRecordViaApi, linkViaApi } from './support/records-api';

async function addCar(page: Page, name: string, warrantyEnds?: string): Promise<void> {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, 'Add a vehicle');
  await page.getByLabel('Name').fill(name);
  if (warrantyEnds !== undefined) await page.getByLabel('Warranty ends on').fill(warrantyEnds);
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

test.describe('the car lifecycle', () => {
  test('a user follows their car from the warranty to the sale, and a new car replaces it', async ({
    page,
  }, testInfo) => {
    // A car's whole life in one journey.
    test.slow();
    await signUpAndEnterApp(page);

    // The car, with a warranty that has not ended.
    await addCar(page, 'Family car', dayFromToday(200));
    await expect(page.getByText('Vehicle · Owned')).toBeVisible();
    const warranty = page.getByRole('region', { name: 'Warranty' });
    await expect(warranty).toContainText('Under warranty until');
    // The day is in the app's own wording ("19 Mar 2027"), never the US order ("Mar 19, 2027").
    await expect(warranty).toContainText(/Under warranty until \d{1,2} [A-Z][a-z]{2} \d{4}/);
    await expect(warranty).not.toContainText(/[A-Z][a-z]{2} \d{1,2}, \d{4}/);
    await keepScreenshot(page, 'item-warranty', testInfo.project.name);
    await expectNoAccessibilityViolations(page);

    // A policy that covers it, confirmed by the user.
    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Next renewal').fill(dayFromToday(90));
    await page.getByRole('checkbox', { name: /Family car/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');
    await page.getByRole('link', { name: 'Family car' }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    // Everything about the car is on its page.
    const connections = page.getByRole('region', { name: 'Everything about this item' });
    await expect(connections).toContainText('Policies and cover');
    await expect(connections.getByRole('link', { name: 'Car insurance' })).toBeVisible();

    // Work done to it, with what it cost.
    const upkeep = page.getByRole('region', { name: 'Maintenance and repairs' });
    await expect(upkeep).toContainText('No work is logged for this item yet.');
    // The forms stay closed until asked for.
    await expect(upkeep.getByRole('form')).toHaveCount(0);
    await upkeep.getByRole('button', { name: 'Log work done' }).click();
    const logWork = upkeep.getByRole('form', { name: 'Log work done' });
    await logWork.getByLabel('What was done').fill('Annual service');
    await logWork.getByLabel('Kind of work').selectOption({ label: 'maintenance' });
    await logWork.getByLabel('Done on').fill(dayFromToday(-14));
    await logWork.getByLabel('Cost (optional)').fill('210.00');
    await logWork.getByLabel('Currency').fill('EUR');
    await logWork.getByRole('button', { name: 'Log work' }).click();
    await expect(upkeep.getByRole('link', { name: 'Annual service' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'What it has cost' })).toContainText('€210');
    await expectNoAccessibilityViolations(page);

    // A claim, tracked with its reference number and a follow-up date.
    const claims = page.getByRole('region', { name: 'Claims' });
    await expect(claims).toContainText('No claims are being tracked for this item.');
    await claims.getByRole('button', { name: 'Track a claim' }).click();
    const trackClaim = claims.getByRole('form', { name: 'Track a claim' });
    await trackClaim.getByLabel('What the claim is for').fill('Insurance claim: dented door');
    await trackClaim.getByLabel('Reference number (optional)').fill('CLM-2027-0042');
    await trackClaim.getByLabel('Follow up on (optional)').fill(dayFromToday(7));
    await trackClaim.getByRole('button', { name: 'Track claim' }).click();
    await expect(claims.getByRole('link', { name: 'Insurance claim: dented door' })).toBeVisible();
    await expect(claims).toContainText('Follow up on');
    await claims.getByRole('link', { name: 'Insurance claim: dented door' }).click();
    await expect(page.getByText('Reference number: CLM-2027-0042')).toBeVisible();
    await page.goBack();

    // Sold: Omniva asks, and assumes nothing.
    const disposal = page.getByRole('region', { name: 'Disposing of this item' });
    await expectNoAccessibilityViolations(page);
    await disposal.getByRole('button', { name: 'Sold it or got rid of it?' }).click();
    const dispose = disposal.getByRole('form', { name: 'Disposing of this item' });
    await dispose.getByLabel('What happened to it').selectOption({ label: 'Sold' });
    await dispose.getByLabel('Sale price (optional)').fill('8500.00');
    await dispose.getByLabel('Currency').fill('EUR');
    await dispose.getByRole('button', { name: 'Mark as disposed of' }).click();

    await expect(page.getByText('Vehicle · Disposed')).toBeVisible();
    await expect(disposal).toContainText('for €8,500');
    await expect(warranty).toContainText('The warranty ended with the item.');
    await expect(disposal).toContainText('Is anything still running for it?');
    await expect(disposal).toContainText('Has “Car insurance” really ended?');
    await expectNoAccessibilityViolations(page);

    // The policy carries on until the user says it has really ended.
    await connections.getByRole('link', { name: 'Car insurance' }).click();
    await expect(page.getByText('Insurance policy · Active')).toBeVisible();
    await page.goBack();
    await disposal.getByRole('button', { name: 'Yes, it has ended: Car insurance' }).click();
    await expect(disposal).toContainText('Nothing else is waiting on this item.');
    await connections.getByRole('link', { name: 'Car insurance' }).click();
    await expect(page.getByText('Insurance policy · Ended')).toBeVisible();

    // A new car replaces it, and the old one keeps its history.
    await addCar(page, 'New car');
    await page.getByRole('button', { name: 'Connect something' }).click();
    await page.getByLabel('This record').selectOption({ label: 'replaces' });
    await page
      .getByLabel('Record', { exact: true })
      .selectOption({ label: 'Family car (Vehicle)' });
    await page.getByRole('button', { name: 'Add link' }).click();
    await expect(page.getByRole('region', { name: 'Everything about this item' })).toContainText(
      'Replaces',
    );
    await page
      .getByRole('region', { name: 'Everything about this item' })
      .getByRole('link', { name: 'Family car' })
      .click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByText('Vehicle · Disposed')).toBeVisible();
    await expect(page.getByRole('region', { name: 'Everything about this item' })).toContainText(
      'Replaced by',
    );
    await expect(
      page.getByRole('list', { name: 'History' }).getByRole('listitem').last(),
    ).toContainText('Created by you');
    await expectNoAccessibilityViolations(page);
  });
});

test.describe('everything about an item', () => {
  test('lists what is linked outside the usual groups under Other, and never says nothing is linked', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    const washer = await createRecordViaApi(page, {
      typeKey: 'appliance',
      title: 'Washing machine',
      fields: {},
    });
    const flat = await createRecordViaApi(page, { typeKey: 'property', title: 'Flat', fields: {} });
    await linkViaApi(page, { from: washer, to: flat, relationship: 'related_to' });

    await page.goto(`/app/records/${washer}`);

    const connections = page.getByRole('region', { name: 'Everything about this item' });
    await expect(connections).toContainText('Other');
    await expect(connections.getByRole('link', { name: 'Flat' })).toBeVisible();
    await expect(connections).not.toContainText('Nothing is linked');
    await keepScreenshot(page, 'item-other-links', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
  });
});
