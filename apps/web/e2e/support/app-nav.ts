import { expect, type Locator, type Page } from '@playwright/test';

/** The app's one navigation: the sidebar on a tablet or computer, the bottom bar on a phone. */
export function appNav(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Modules' });
}

/** The phone bar's "More" button; only visible on a phone. */
export function moreButton(page: Page): Locator {
  return appNav(page).getByRole('button', { name: 'More', exact: true });
}

/** Opens the phone's "More" sheet, and returns it. */
export async function openMoreSheet(page: Page): Promise<Locator> {
  await moreButton(page).click();
  const sheet = page.getByRole('dialog', { name: 'More' });
  await sheet.waitFor();
  return sheet;
}

/**
 * Clicks a link of the app's navigation by its name. On a tablet or a computer it sits in the
 * sidebar; on a phone it is in the bottom bar, or, for the areas, Recurring, Activity, Digest
 * and Settings, in the "More" sheet, which this opens first.
 */
export async function openAppLink(
  page: Page,
  name: string,
  options: { readonly exact?: boolean } = {},
): Promise<void> {
  const { exact = false } = options;
  const inBar = appNav(page).getByRole('link', { name, exact });
  if (await inBar.isVisible()) {
    await inBar.click();
    return;
  }
  const sheet = await openMoreSheet(page);
  await sheet.getByRole('link', { name, exact }).click();
}

/** Signs out from wherever the sidebar or the "More" sheet keeps the button. */
export async function signOutOfApp(page: Page): Promise<void> {
  // Settings has its own Sign out beside the sidebar's: either ends the session.
  const signOut = page.getByRole('button', { name: 'Sign out', exact: true }).first();
  if (!(await signOut.isVisible())) await openMoreSheet(page);
  await signOut.click();
}

/** Opens Quick add through the Add menu, which holds it on every size. */
export async function openQuickAdd(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: /Quick add/ }).click();
}

/** Checks the signed-in email is shown: in the sidebar, or on a phone in the "More" sheet. */
export async function expectSignedInAs(page: Page, email: string): Promise<void> {
  if (await moreButton(page).isVisible()) {
    const sheet = await openMoreSheet(page);
    await expect(sheet.getByText(email)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
  } else {
    await expect(page.getByText(email)).toBeVisible();
  }
}
