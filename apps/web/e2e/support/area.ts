import { expect, type Page } from '@playwright/test';

/** An area page's one "New…" button, which lists what can be added there. */
export async function openNewMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'New…', exact: true }).click();
}

/** Adds a record on an area page: opens "New…" and chooses the Type ("Add a vehicle"). */
export async function addInArea(page: Page, add: string): Promise<void> {
  await openNewMenu(page);
  const item = page.getByRole('menuitem', { name: add });
  await expect(item).toBeVisible();
  await item.click();
}
