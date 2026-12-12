import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { keepScreenshot } from './support/screenshot';

const PARTS = ['Web app', 'API', 'Database', 'Redis', 'Worker'];

test('the health page lists each checked part with its status word', async ({ page }, testInfo) => {
  await page.goto('/health');
  await expect(page).toHaveTitle(/System health/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('System health');
  // The Omniva name sits at the top as the logo, not as a link or menu.
  await expect(page.getByTestId('health-logo')).toHaveText('Omniva');

  const rows = page.getByRole('list', { name: 'Components' }).getByRole('listitem');
  await expect(rows).toHaveCount(PARTS.length);
  for (const [index, part] of PARTS.entries()) {
    await expect(rows.nth(index)).toContainText(part);
    await expect(rows.nth(index)).toContainText(/Up|Down|Unknown|Checking/);
  }
  await expect(rows.nth(0)).toContainText('Up');
  // Once the API answers, no row is still checking.
  await expect(page.getByText('Checking…')).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('Everything is working.');

  // A technical page: no navigation, no way into the app.
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expectNoAccessibilityViolations(page);
  await keepScreenshot(page, 'health', testInfo.project.name);
});
