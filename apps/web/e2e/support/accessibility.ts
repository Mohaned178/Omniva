import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

const WCAG_22_AA_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/** Every journey checks each screen it reaches against WCAG 2.2 AA (spec, Seam 3). */
export async function expectNoAccessibilityViolations(page: Page): Promise<void> {
  await entrancesFinished(page);
  const results = await new AxeBuilder({ page }).withTags(WCAG_22_AA_TAGS).analyze();
  expect(results.violations).toEqual([]);
}

/**
 * Dialogs, menus and toasts fade in (globals.css). Checked mid-fade, a button's colours are
 * blended with what is behind it and its contrast reads lower than the user ever sees.
 * Endless animations, such as a spinner, are not waited for.
 */
async function entrancesFinished(page: Page): Promise<void> {
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity)
        .map((animation) => animation.finished.catch(() => undefined)),
    ),
  );
}
