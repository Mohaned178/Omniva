import type { Page } from '@playwright/test';

/** Opens Quick add's "Add a hint (optional)" fold, which starts closed. */
export async function openHints(page: Page): Promise<void> {
  const fold = page.locator('summary', { hasText: 'Add a hint' });
  if ((await fold.locator('xpath=..').getAttribute('open')) === null) await fold.click();
}
