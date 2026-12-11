import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

const SUGGESTION_TIMEOUT_MS = 30_000;
const NOTE = 'Gym membership 30 a month, renews yearly';

async function capture(page: Page, text: string): Promise<void> {
  await page.goto('/app/capture');
  await page.getByLabel('What do you want to remember?').fill(text);
  await page.getByRole('button', { name: 'Add to Inbox' }).click();
  await expect(page.getByText('Added to your Inbox.')).toBeVisible();
}

test.describe('the Inbox: merging a duplicate', () => {
  // The suggestion comes from the worker, so the journey waits for it.
  test.setTimeout(120_000);

  test('asks before it merges two captures, and merging cannot be undone, so cancelling keeps both', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await capture(page, NOTE);
    await capture(page, NOTE);
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Inbox' })).toBeVisible();

    const waiting = page.getByRole('list', { name: 'Captures waiting to be sorted' });
    // Both copies may be flagged, and a suggestion is itself a list item: take the first capture.
    const flagged = waiting
      .getByRole('listitem')
      .filter({ hasText: 'Is this a duplicate' })
      .first();
    await expect(async () => {
      await page.reload();
      await expect(flagged).toBeVisible({ timeout: 2000 });
    }).toPass({ timeout: SUGGESTION_TIMEOUT_MS });
    await expect(waiting.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(2);

    // By keyboard: Enter opens the question, focus moves into it, and Escape or "Keep both"
    // hands focus back to the button that asked. Asking changes nothing; both captures stay.
    const merge = flagged.getByRole('button', { name: 'Merge them' });
    const dialog = page.getByRole('dialog', { name: 'Merge these two captures?' });
    await merge.focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toContainText('can’t be undone');
    await expect(dialog.locator(':focus')).toHaveCount(1);
    await expectNoAccessibilityViolations(page);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(merge).toBeFocused();
    await page.keyboard.press('Enter');
    await dialog.getByRole('button', { name: 'Keep both' }).focus();
    await page.keyboard.press('Enter');
    await expect(dialog).toBeHidden();
    await expect(merge).toBeFocused();
    await expect(waiting.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(2);

    // Confirming merges them into one.
    await merge.click();
    await dialog.getByRole('button', { name: 'Merge them' }).click();
    await expect(dialog).toBeHidden();
    await expect(waiting.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(1);
    await expect(page.getByText('Is this a duplicate')).toHaveCount(0);
  });
});

test.describe('the Inbox: sorting', () => {
  test('pressing Sort with no kind chosen says so, and sorting works once one is', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await capture(page, 'Warranty card for the new dishwasher');
    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const card = page
      .getByRole('list', { name: 'Captures waiting to be sorted' })
      .getByRole('listitem')
      .filter({ hasText: 'Warranty card' });
    const kind = card.getByLabel('Sort into');

    await card.getByRole('button', { name: 'Sort' }).click();
    await expect(kind).toBeFocused();
    await expect(kind).toHaveAttribute('aria-invalid', 'true');
    await expect(card.getByRole('alert')).toHaveText('Choose a kind of record first.');
    await expect(kind).toHaveAccessibleDescription('Choose a kind of record first.');
    await expectNoAccessibilityViolations(page);

    await kind.selectOption({ label: 'Insurance policy' });
    await expect(card.getByRole('alert')).toHaveCount(0);
    await card.getByRole('link', { name: 'Sort' }).click();
    await expect(page.getByLabel('Name')).toHaveValue('Warranty card for the new dishwasher');
  });
});
