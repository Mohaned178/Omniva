import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { dayFromToday } from './support/days';
import { createRecordViaApi, linkViaApi } from './support/records-api';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp, signUpAndVerify } from './support/session';

test.describe('wording that reads naturally', () => {
  test('a loan asks how often you pay and for the next payment, never a renewal', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await page.goto('/app/records/new/loan');
    await expect(page.getByLabel('Next payment')).toBeVisible();
    await expect(page.getByLabel('Next renewal')).toHaveCount(0);
    await expect(page.getByRole('radiogroup', { name: 'How often you pay' })).toBeVisible();
    await expect(page.getByText('How often it renews')).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'loan-form', testInfo.project.name);
  });

  test('a free trial says when it ends, not when it renews', async ({ page }, testInfo) => {
    await signUpAndEnterApp(page);
    await createRecordViaApi(page, {
      typeKey: 'free_trial',
      title: 'Disney+ trial',
      fields: { trialEndsOn: dayFromToday(20) },
    });
    await openAppLink(page, 'Subscriptions & Services');
    const next = page.getByRole('region', { name: /Disney\+ trial/ });
    await expect(next).toContainText('Trial ends');
    await expect(next).not.toContainText('Next renewal');
    await keepScreenshot(page, 'trial-row', testInfo.project.name);
  });

  test('a link reads naturally from the other side', async ({ page }, testInfo) => {
    await signUpAndEnterApp(page);
    const laptop = await createRecordViaApi(page, {
      typeKey: 'electronics',
      title: 'Laptop',
      fields: {},
    });
    const repair = await createRecordViaApi(page, {
      typeKey: 'subscription',
      title: 'Laptop plan',
      fields: {},
    });
    await linkViaApi(page, { from: repair, to: laptop, relationship: 'costs' });
    await page.goto(`/app/records/${laptop}`);
    const links = page.getByRole('region', { name: 'Connected', exact: true });
    await expect(links).toContainText('costs this item');
    await expect(links).not.toContainText('has cost');
    await expect(links).not.toContainText('this electronics');
    // From the other side the sentence still reads: "incurs", never "has cost this cost".
    await page.goto(`/app/records/${repair}`);
    await expect(links).toContainText('incurs this');
    await expect(links).not.toContainText('has cost');
    await keepScreenshot(page, 'link-other-side', testInfo.project.name);
  });

  test('a new receipt offers subscriptions and other commitments to attach to', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await createRecordViaApi(page, {
      typeKey: 'subscription',
      title: 'Netflix',
      fields: { renewsOn: dayFromToday(30) },
    });
    await createRecordViaApi(page, { typeKey: 'loan', title: 'Car loan', fields: {} });
    await page.goto('/app/records/new/receipt_or_invoice');
    await expect(page.getByRole('heading', { name: 'Connect it?' })).toBeVisible();
    await expect(page.getByText('Is this a receipt or invoice for one of these?')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: /Netflix/ })).not.toBeChecked();
    await expect(page.getByRole('checkbox', { name: /Car loan/ })).not.toBeChecked();
    await expectNoAccessibilityViolations(page);
  });

  test('the search field shows an ink ring when it has focus', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'phone', 'The search field shows from the tablet up');
    await signUpAndEnterApp(page);
    const field = page.getByRole('searchbox', { name: 'Search your records' });
    await field.focus();
    const box = field.locator('xpath=ancestor::form');
    await expect(box).toHaveCSS('outline-style', 'solid');
    await expect(box).toHaveCSS('outline-width', '3px');
    await expect(box).toHaveCSS('outline-color', 'rgb(43, 38, 32)');
  });
});

test.describe('the first-session subscription questions', () => {
  test('ask every month or every year, with month chosen, and the reminder fits', async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'What am I paying for?', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Which streaming service do you pay for?',
    );
    const cycle = page.getByRole('radiogroup', {
      name: 'Is it charged every month or every year?',
    });
    await expect(cycle.getByRole('radio', { name: 'Every month' })).toBeChecked();
    // A month's cycle gets the short reminder, not the Type's long one.
    await expect(page.getByLabel('Remind me')).toHaveValue('3');
    await page.getByLabel('Name').fill('Netflix');
    await page.getByLabel('Renews on').fill(dayFromToday(40));
    await keepScreenshot(page, 'first-session-cycle', testInfo.project.name);
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save and continue' }).click();

    // The record is saved with the cycle chosen.
    await expect(page.getByText('Question 2 of 6')).toBeVisible();
    await page.getByRole('radio', { name: 'Every year' }).check();
    await expect(page.getByLabel('Remind me')).not.toHaveValue('');
    await expect(page.getByRole('radio', { name: 'Every year' })).toBeChecked();
  });
});
