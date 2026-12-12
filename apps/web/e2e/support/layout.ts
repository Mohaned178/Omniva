import { expect, type Locator, type Page } from '@playwright/test';

/** The page does not scroll sideways: nothing runs past the right edge of the screen. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const widths = await page.evaluate(() => ({
    content: document.documentElement.scrollWidth,
    screen: window.innerWidth,
  }));
  expect(widths.content).toBeLessThanOrEqual(widths.screen);
}

/** Every item sits inside its card: none sticks out past the card's right edge. */
export async function expectItemsWithin(items: Locator, card: Locator): Promise<void> {
  const cardBox = await card.boundingBox();
  if (cardBox === null) throw new Error('The card is not on the page');
  const count = await items.count();
  expect(count).toBeGreaterThan(0);
  for (let index = 0; index < count; index += 1) {
    const box = await items.nth(index).boundingBox();
    if (box === null) throw new Error('An item is not on the page');
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width + 0.5);
  }
}
