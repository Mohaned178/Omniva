import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';

/** The worker checks every second here, and email goes out in real time. */
const REMINDER_TIMEOUT_MS = 30_000;

async function addVehicle(page: Page, name: string, registrationExpiresOn: string): Promise<void> {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, 'Add a vehicle');
  await page.getByLabel('Name').fill(name);
  await page.getByLabel('Registration expires').fill(registrationExpiresOn);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

test.describe('Reminders', () => {
  test('a user sees the reminder Omniva will set for each date, changes it, and finds it on the record', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family car');
    await page.getByLabel('Registration expires').fill(dayFromToday(90));

    const reminders = page.getByRole('radiogroup', { name: 'Remind me' });
    for (const reminder of [reminders.nth(0), reminders.nth(1)]) {
      await expect(
        reminder.getByRole('radio', { name: '30 days before (suggested)' }),
      ).toBeChecked();
    }
    await reminders.nth(0).getByRole('radio', { name: '1 week before' }).click();
    await reminders.nth(1).getByRole('radio', { name: 'No reminder' }).click();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByText('Reminder 1 week before')).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });

  test('a user sees a reminder under Coming up, marks one handled and snoozes another', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    // Journeys run on the real clock, so the email must not wait out the night's quiet hours.
    await openAppLink(page, 'Settings');
    await page.getByLabel('Keep quiet hours').uncheck();
    await page.getByRole('button', { name: 'Save settings' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Settings saved' })).toBeVisible();
    // Both reminders, 30 days before by default, are due at once: the first is urgent.
    await addVehicle(page, 'Runabout', dayFromToday(3));
    await addVehicle(page, 'Tourer', dayFromToday(20));

    await page.goto('/app');
    const attention = page.getByRole('region', { name: 'Coming up' });
    const runabout = attention.getByRole('listitem').filter({ hasText: 'Runabout' });
    const tourer = attention.getByRole('listitem').filter({ hasText: 'Tourer' });
    await expect(async () => {
      await page.reload();
      await expect(runabout.getByText('Reminder sent by email')).toBeVisible({ timeout: 1000 });
      await expect(tourer.getByText('Reminder', { exact: true })).toBeVisible({ timeout: 1000 });
      await expect(
        runabout.locator('[data-slot="status-pill"] svg[aria-hidden="true"]'),
      ).toHaveCount(1, { timeout: 1000 });
    }).toPass({ timeout: REMINDER_TIMEOUT_MS });
    await expectNoAccessibilityViolations(page);

    await runabout.getByRole('button', { name: 'Actions for Runabout' }).click();
    await page.getByRole('menuitem', { name: 'Handled' }).click();
    await expect(runabout).toBeHidden();
    await expect(
      page
        .getByRole('listitem')
        .filter({ hasText: /Noted\. You won’t be reminded about Runabout/ }),
    ).toBeVisible();
    await tourer.getByRole('button', { name: 'Actions for Tourer' }).click();
    await page.getByRole('menuitem', { name: 'Snooze for a week' }).click();
    await expect(tourer).toBeHidden();
    await expect(
      page
        .getByRole('listitem')
        .filter({ hasText: /Noted\. You will be reminded about Tourer again on/ }),
    ).toBeVisible();
    await expect(page.getByText('Nothing is coming up.')).toBeVisible();
  });
});
