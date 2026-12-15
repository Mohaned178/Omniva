import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { comingUp, decisionCard } from './support/overview';
import { signUpAndEnterApp } from './support/session';
import { addInArea } from './support/area';
import { dayFromToday } from './support/days';
import { keepScreenshot } from './support/screenshot';

/** A monthly subscription with a price, renewing in `days` days: what the decision card asks about. */
async function addRenewal(page: Page, name: string, days: number): Promise<void> {
  await openAppLink(page, 'Recurring', { exact: true });
  await page.getByRole('checkbox', { name, exact: true }).check();
  await page.getByRole('button', { name: 'Add selected' }).click();
  await page.getByRole('region', { name: 'Renewals' }).getByRole('link', { name }).click();
  await page.getByRole('link', { name: 'Edit' }).click();
  await page.getByLabel('Cost').fill('12.99');
  await page.getByLabel('Currency').fill('EUR');
  await page.getByLabel('Next renewal').fill(dayFromToday(days));
  await page.getByRole('radio', { name: 'Month' }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}

async function openOverview(page: Page): Promise<void> {
  await page.getByRole('link', { name: 'Overview' }).click();
  await expect(page).toHaveURL(/\/app$/);
}

test.describe('The Overview decision card', () => {
  test('a renewal in three days is asked about once, and Keep it answers it, with Undo', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Netflix', 3);
    await openOverview(page);

    const card = decisionCard(page);
    await expect(card.getByRole('heading', { level: 2 })).toHaveText(
      'Netflix renews in 3 days. Keep it?',
    );
    await expect(card).toContainText('€12.99 a month, expected on');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('One decision.');
    // The card asks about it, so Coming up does not list it a second time.
    await expect(comingUp(page).getByText('Netflix')).toHaveCount(0);
    await expectNoAccessibilityViolations(page);

    await card.getByRole('button', { name: 'Keep it' }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Kept.' })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    // Undo brings the question back; answering again and saying Okay clears the card.
    await card.getByRole('button', { name: 'Undo' }).click();
    await expect(card.getByRole('heading', { level: 2 })).toHaveText(
      'Netflix renews in 3 days. Keep it?',
    );
    await card.getByRole('button', { name: 'Keep it' }).click();
    await card.getByRole('button', { name: 'Okay' }).click();
    await expect(card).toHaveCount(0);

    await page.reload();
    await expect(card).toHaveCount(0);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Nothing needs you');
  });

  test('Cancel it starts the cancellation, and Undo withdraws it', async ({ page }) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Spotify', 3);
    await openOverview(page);

    const card = decisionCard(page);
    await card.getByRole('button', { name: 'Cancel it' }).click();
    await expect(
      page.getByRole('status').filter({ hasText: 'Started cancelling Spotify.' }),
    ).toContainText('Omniva marks it ended only when you say so.');
    await expectNoAccessibilityViolations(page);

    await card.getByRole('button', { name: 'Undo' }).click();
    await expect(card.getByRole('heading', { level: 2 })).toHaveText(
      'Spotify renews in 3 days. Keep it?',
    );

    // Not cancelled, and not ended: the subscription is as it was.
    await openAppLink(page, 'Recurring', { exact: true });
    await page
      .getByRole('region', { name: 'Renewals' })
      .getByRole('link', { name: 'Spotify' })
      .click();
    await expect(page.getByText('Subscription · Active')).toBeVisible();
  });

  test('Ask me on… asks again on the day the user chooses, up to the renewal date', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Netflix', 3);
    await openOverview(page);

    const card = decisionCard(page);
    await card.getByRole('button', { name: 'Ask me on…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ask me on…' });
    // The day before it renews, and the picker goes no further than the renewal itself.
    await expect(dialog.getByLabel('Day')).toHaveValue(dayFromToday(2));
    await expect(dialog.getByLabel('Day')).toHaveAttribute('min', dayFromToday(1));
    await expect(dialog.getByLabel('Day')).toHaveAttribute('max', dayFromToday(3));
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'u04-ask-me-on', testInfo.project.name);
    await dialog.getByLabel('Day').fill(dayFromToday(3));
    await dialog.getByRole('button', { name: 'Ask me then' }).click();

    await expect(
      page.getByRole('status').filter({ hasText: 'you will be asked about Netflix again on' }),
    ).toBeVisible();
    await card.getByRole('button', { name: 'Okay' }).click();
    await expect(card).toHaveCount(0);
    await expect(comingUp(page).getByText('Netflix')).toHaveCount(0);
  });

  test('Ask me on… starts a day before a renewal that is further off, and refuses a day past it', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Spotify', 6);
    await openOverview(page);

    await decisionCard(page).getByRole('button', { name: 'Ask me on…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Ask me on…' });
    await expect(dialog.getByLabel('Day')).toHaveValue(dayFromToday(5));
    await dialog.getByLabel('Day').fill(dayFromToday(7));
    await expect(dialog.getByRole('button', { name: 'Ask me then' })).toBeDisabled();
    await dialog.getByLabel('Day').fill(dayFromToday(6));
    await expect(dialog.getByRole('button', { name: 'Ask me then' })).toBeEnabled();
  });

  test('a renewal that is due today is asked about with Keep and Cancel only, as no day is left to ask on', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Netflix', 0);
    await openOverview(page);

    const card = decisionCard(page);
    await expect(card.getByRole('button', { name: 'Keep it' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Cancel it' })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Ask me on…' })).toHaveCount(0);
  });

  test('the three answers are reachable and usable from the keyboard alone', async ({ page }) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Netflix', 3);
    await openOverview(page);

    const card = decisionCard(page);
    await card.getByRole('button', { name: 'Keep it' }).focus();
    await page.keyboard.press('Tab');
    await expect(card.getByRole('button', { name: 'Cancel it' })).toBeFocused();
    await page.keyboard.press('Tab');
    const askMeOn = card.getByRole('button', { name: 'Ask me on…' });
    await expect(askMeOn).toBeFocused();

    // The dialog takes focus, closes on Escape, and hands focus back.
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Ask me on…' }).getByLabel('Day')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(askMeOn).toBeFocused();

    // Keep it, by Enter, is the answer.
    await card.getByRole('button', { name: 'Keep it' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('status').filter({ hasText: 'Kept.' })).toBeVisible();
  });

  test('the greeting counts the decision and the renewals, in short names and plain money', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await addRenewal(page, 'Netflix', 3);
    await addRenewal(page, 'Spotify', 9);
    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Cost').fill('412');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('Next renewal').fill(dayFromToday(12));
    await page.getByRole('radio', { name: 'Year' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Car insurance');
    await openOverview(page);

    await expect(page.getByRole('heading', { level: 1 })).toContainText(
      'One decision, two renewals.',
    );
    // Whole amounts have no cents; a short area name shows, and the full one stays its link name.
    const insurance = comingUp(page).getByRole('listitem').filter({ hasText: 'Car insurance' });
    await expect(insurance).toContainText('Subscriptions · renews');
    await expect(insurance).toContainText('€412 expected');
    await expect(insurance).not.toContainText('€412.00');
    await expect(
      page
        .getByRole('region', { name: 'Your areas' })
        .getByRole('link', { name: 'Subscriptions & Services' }),
    ).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
