import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';

const PUBLIC_PAGES = [
  { path: '/', heading: /keep track of what matters/i },
  { path: '/features', heading: /features/i },
  { path: '/how-it-works', heading: /how it works/i },
  { path: '/pricing', heading: /pricing/i },
  { path: '/privacy', heading: /privacy/i },
  { path: '/faq', heading: /questions/i },
] as const;

test.describe('a visitor browsing the public website without an account', () => {
  for (const { path, heading } of PUBLIC_PAGES) {
    test(`${path} shows its page and passes WCAG 2.2 AA checks`, async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
      await expectNoAccessibilityViolations(page);
    });

    test(`${path} has no horizontal scrolling`, async ({ page }) => {
      await page.goto(path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow).toBeLessThanOrEqual(0);
    });
  }

  test('uses the riso page-title style and design tokens', async ({ page }) => {
    await page.goto('/privacy');
    const style = await page.evaluate(() => {
      // A bare h1: pages still carry their own weight classes until M2/M3 migrate them.
      const h1 = getComputedStyle(document.body.appendChild(document.createElement('h1')));
      const root = getComputedStyle(document.documentElement);
      return {
        weight: h1.fontWeight,
        size: h1.fontSize,
        divider: root.getPropertyValue('--divider-soft').trim(),
        cardShadow: root.getPropertyValue('--shadow-card').trim(),
        grain: getComputedStyle(document.body).backgroundImage,
      };
    });
    expect(style.weight).toBe('800');
    expect(style.size).toBe('44px');
    expect(style.divider).toBe('#e4d9c4');
    // The production build may inline the outline colour, so check the offset, not the colour's spelling.
    expect(style.cardShadow).toMatch(/^5px 5px 0 /);
    expect(style.grain).toContain('feTurbulence');
  });

  test('reaches every public page from the navigation', async ({ page }) => {
    await page.goto('/');
    for (const name of ['Features', 'How it works', 'Pricing', 'Privacy', 'FAQ']) {
      await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click();
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    }
  });

  test('shows placeholder screenshots of the app', async ({ page }) => {
    await page.goto('/features');
    await expect(page.getByRole('img', { name: /placeholder screenshot/i }).first()).toBeVisible();
  });

  test('is sent to sign up when choosing to get started', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('link', { name: 'Get started' }).first().click();
    await expect(page).toHaveURL(/\/sign-up$/);
  });

  test('is sent to sign in when trying to open the app', async ({ page }) => {
    await page.goto('/app');
    await expect(page).toHaveURL(/\/sign-in/);
  });

  test('sets no cookies', async ({ page, context }) => {
    await page.goto('/');
    expect(await context.cookies()).toEqual([]);
  });

  test('counts each page viewed by its name alone, sending and setting no cookie', async ({
    page,
    context,
  }) => {
    const viewed = page.waitForRequest((request) => request.url().endsWith('/v1/page-views'));
    await page.goto('/pricing');
    const request = await viewed;
    const response = await request.response();

    expect(request.postDataJSON()).toEqual({ page: 'pricing' });
    expect(await request.headerValue('cookie')).toBeNull();
    expect(await request.headerValue('referer')).toBeNull();
    expect(response?.status()).toBe(204);
    expect(await response?.headerValue('set-cookie')).toBeNull();

    const next = page.waitForRequest((sent) => sent.url().endsWith('/v1/page-views'));
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'FAQ' }).click();
    expect((await next).postDataJSON()).toEqual({ page: 'faq' });
    expect(await context.cookies()).toEqual([]);
  });
});
