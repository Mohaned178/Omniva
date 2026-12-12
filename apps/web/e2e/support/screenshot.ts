import { expect, type Page } from '@playwright/test';

/**
 * Set SCREENSHOT_DIR to keep a picture of the screen, named for the device it ran on. It is
 * taken as in Figma: a workspace with its time zone chosen (so no notice), Figma's desktop
 * width, and nothing focused or selected.
 */
export async function keepScreenshot(page: Page, name: string, device: string): Promise<void> {
  const dir = process.env['SCREENSHOT_DIR'];
  if (dir === undefined) return;
  const useTimeZone = page.getByRole('button', { name: /^Use (?!this date$)/ });
  if (await useTimeZone.isVisible()) {
    await useTimeZone.click();
    await expect(useTimeZone).toBeHidden();
  }
  if (device === 'desktop') await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.getSelection()?.removeAllRanges();
  });
  await page.screenshot({ path: `${dir}/${name}-${device}.png`, fullPage: true });
}
