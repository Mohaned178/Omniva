import { expect, test, type Locator } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { keepScreenshot } from './support/screenshot';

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

  for (const { path, alt } of [
    { path: '/features', alt: /Overview of an invented workspace/ },
    { path: '/how-it-works', alt: /Calendar of an invented workspace/ },
  ]) {
    test(`${path} shows a real screenshot of the app, loaded lazily`, async ({ page }) => {
      await page.goto(path);
      const picture = page.getByRole('img', { name: alt });
      await expect(picture).toHaveAttribute('loading', 'lazy');
      await picture.scrollIntoViewIfNeeded();
      await expect(picture).toBeVisible();
      await expect
        .poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth))
        .toBeGreaterThan(0);
      // The old placeholders are gone.
      await expect(page.getByRole('img', { name: /placeholder screenshot/i })).toHaveCount(0);
    });
  }

  test('titles its pages in the 56px site style, smaller on a phone', async ({
    page,
  }, testInfo) => {
    await page.goto('/features');
    const size = await page
      .getByRole('heading', { level: 1 })
      .evaluate((h1) => getComputedStyle(h1).fontSize);
    expect(size).toBe(testInfo.project.name === 'phone' ? '40px' : '56px');
  });

  test('says on Features that the workspace is private, not that it is shared', async ({
    page,
  }) => {
    await page.goto('/features');
    await expect(page.getByRole('heading', { name: 'Private by default' })).toBeVisible();
    await expect(
      page.getByText(
        'Your workspace is yours. Nothing in it is shared, and staff have no routine access.',
      ),
    ).toBeVisible();
    await expect(page.getByText(/share on your terms|invite family/i)).toHaveCount(0);
  });

  test('lists the privacy commitments, deletion within 14 days of backups, and the website callout', async ({
    page,
  }) => {
    await page.goto('/privacy');
    const commitments = page.getByRole('list', { name: 'Our commitments' }).getByRole('listitem');
    await expect(commitments).toHaveCount(6);
    await expect(commitments.nth(3)).toContainText(
      'Deleting your data really deletes it: gone from live systems at once and from backups within 14 days.',
    );
    await expect(commitments.nth(4)).toContainText('Nothing is shared unless you share it.');
    await expect(page.getByText('This public website sets no cookies')).toBeVisible();
  });

  test('lists the three promises on Pricing and goes on to sign up', async ({ page }) => {
    await page.goto('/pricing');
    await expect(
      page.getByRole('heading', { level: 2, name: 'What will not change' }),
    ).toBeVisible();
    await expect(
      page.getByRole('list', { name: 'What will not change' }).getByRole('listitem'),
    ).toHaveCount(3);
    await page.getByRole('link', { name: 'Create your account' }).click();
    await expect(page).toHaveURL(/\/sign-up$/);
  });

  test('numbers the four steps of How it works and offers Get started below them', async ({
    page,
  }) => {
    await page.goto('/how-it-works');
    await expect(
      page.getByRole('list', { name: 'The four steps' }).getByRole('listitem'),
    ).toHaveCount(4);
    await page.getByRole('link', { name: 'Get started' }).last().click();
    await expect(page).toHaveURL(/\/sign-up$/);
  });

  test.describe('the FAQ accordion', () => {
    const FIRST = /A personal life management platform/;
    const DATA =
      'Only you. Staff have no routine access, and we never sell your data or use it to train AI models.';

    test('opens the first answer and the others on a click or the keyboard', async ({ page }) => {
      await page.goto('/faq');
      await expect(page.getByText(FIRST)).toBeVisible();
      await expect(page.getByText(DATA)).toBeHidden();

      await page.getByText('Who can see my data?').click();
      await expect(page.getByText(DATA)).toBeVisible();

      const account = page.locator('summary', { hasText: 'Do I need an account?' });
      await account.focus();
      await page.keyboard.press('Enter');
      await expect(page.getByText(/You can read these pages without one/)).toBeVisible();
      await page.keyboard.press('Enter');
      await expect(page.getByText(/You can read these pages without one/)).toBeHidden();
    });

    test('keeps every answer reachable, from a target at least 44px tall', async ({ page }) => {
      await page.goto('/faq');
      const summaries = page.locator('details > summary');
      await expect(summaries).toHaveCount(5);
      for (const summary of await summaries.all()) {
        await summary.scrollIntoViewIfNeeded();
        expect((await summary.boundingBox())?.height).toBeGreaterThanOrEqual(44);
        const card = summary.locator('xpath=..');
        if ((await card.getAttribute('open')) === null) await summary.click();
        await expect(card.locator('p')).toBeVisible();
      }
      await expect(page.getByText('Yes. You can export everything, anytime.')).toBeVisible();
    });

    test('shows a minus on the open card and a plus on the closed ones', async ({ page }) => {
      await page.goto('/faq');
      // What is drawn, not the text in the page (which holds both glyphs, one of them hidden).
      const drawn = (summary: Locator) =>
        summary.evaluate((element) => (element as HTMLElement).innerText);
      expect(await drawn(page.locator('details[open] summary'))).toContain('\u2212');
      const closed = page.locator('details:not([open]) summary');
      for (const summary of await closed.all()) expect(await drawn(summary)).toContain('+');
    });
  });

  for (const { path } of PUBLIC_PAGES.slice(1)) {
    test(`keeps a picture of ${path}`, async ({ page }, testInfo) => {
      test.skip(process.env['SCREENSHOT_DIR'] === undefined, 'Pictures are kept only on request');
      await page.goto(path);
      // Lazy pictures load as they come near: scroll down so the whole page is drawn.
      await page.evaluate(async () => {
        for (let y = 0; y < document.body.scrollHeight; y += 400) {
          window.scrollTo(0, y);
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
        window.scrollTo(0, 0);
      });
      await keepScreenshot(page, path.slice(1), testInfo.project.name);
    });
  }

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
