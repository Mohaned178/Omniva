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

    // Asking changes nothing; "Keep both" closes the question and both captures stay.
    await flagged.getByRole('button', { name: 'Merge them' }).click();
    const dialog = page.getByRole('dialog', { name: 'Merge these two captures?' });
    await expect(dialog).toContainText('can’t be undone');
    await expectNoAccessibilityViolations(page);
    await dialog.getByRole('button', { name: 'Keep both' }).click();
    await expect(dialog).toBeHidden();
    await expect(waiting.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(2);

    // Confirming merges them into one.
    await flagged.getByRole('button', { name: 'Merge them' }).click();
    await dialog.getByRole('button', { name: 'Merge them' }).click();
    await expect(dialog).toBeHidden();
    await expect(waiting.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(1);
    await expect(page.getByText('Is this a duplicate')).toHaveCount(0);
  });
});
