import { expect, type Locator, type Page } from '@playwright/test';
import { openAppLink } from './app-nav';
import { addInArea } from './area';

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

/**
 * A day as an area card words it: "14 Dec", with the year when it is not this one ("6 Feb 2027").
 * Written here from the day's parts, so a journey asserts the wording rather than the app's code.
 */
export function shortDayWording(isoDay: string): string {
  const day = new Date(`${isoDay}T00:00:00Z`);
  const month = day.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const text = `${String(day.getUTCDate())} ${month}`;
  return day.getUTCFullYear() === new Date().getUTCFullYear()
    ? text
    : `${text} ${String(day.getUTCFullYear())}`;
}

/** A day as a sentence words it: "14 December", with the year when it is not this one. */
export function longDayWording(isoDay: string): string {
  const day = new Date(`${isoDay}T00:00:00Z`);
  const month = day.toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
  const text = `${String(day.getUTCDate())} ${month}`;
  return day.getUTCFullYear() === new Date().getUTCFullYear()
    ? text
    : `${text} ${String(day.getUTCFullYear())}`;
}

/** Adds a record in an area through its form, with the one date the form is asked for. */
export async function addRecord(
  page: Page,
  module: string,
  add: string,
  name: string,
  dateLabel: string,
  date: string,
): Promise<void> {
  await openAppLink(page, module);
  await addInArea(page, add);
  await page.getByLabel('Name').fill(name);
  await page.getByLabel(dateLabel).fill(date);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(name);
}
