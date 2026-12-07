import { expect, type Locator, type Page } from '@playwright/test';

/** The Overview's greeting, which is the page's title: "Good morning." and what needs the user. */
export const GREETING = /^Good (morning|afternoon|evening)\./;

/** The Overview is showing: its title is the greeting, and the tab still says "Overview". */
export async function expectOnOverview(page: Page): Promise<void> {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(GREETING);
  await expect(page).toHaveTitle(/Overview/);
}

/** The Coming up card. */
export function comingUp(page: Page): Locator {
  return page.getByRole('region', { name: 'Coming up' });
}

/** The decision card, while the Overview asks about one. */
export function decisionCard(page: Page): Locator {
  return page.locator('[data-slot="decision-card"]');
}
