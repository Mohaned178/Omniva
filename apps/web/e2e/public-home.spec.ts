import { expect, test } from '@playwright/test';
import { keepScreenshot } from './support/screenshot';

const AREAS = [
  'Documents & Files',
  'Assets & Possessions',
  'Subscriptions & Services',
  'Finance & Wealth',
  'Home Management',
  'Productivity',
  'Travel & Experiences',
  'Social & Relationships',
];

test.describe('the public home page', () => {
  test('has the hero, three pillars, the areas and a call to action, under one h1', async ({
    page,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 }).locator('span')).toHaveText(
      'what is coming',
    );
    await expect(page.getByText('Personal life management')).toBeVisible();
    await expect(page.getByRole('link', { name: 'See how it works' })).toHaveAttribute(
      'href',
      '/how-it-works',
    );

    const main = page.getByRole('main');
    await expect(
      main.getByRole('heading', { level: 2, name: 'Made for people who organize life by hand' }),
    ).toBeVisible();
    await expect(main.getByRole('heading', { level: 3 })).toHaveText([
      'Everything connected',
      'Told before it slips',
      'You stay in control',
    ]);
    await expect(
      main.getByRole('heading', { level: 2, name: 'One home for every part of life' }),
    ).toBeVisible();
    await expect(
      main.getByRole('heading', { level: 2, name: 'Start with the one date that matters' }),
    ).toBeVisible();
    await expect(main.getByRole('link', { name: 'Create your account' })).toHaveAttribute(
      'href',
      '/sign-up',
    );
    await expect(page.getByText('End-to-end')).toHaveCount(0);
  });

  test('lists the eight areas as plain chips, not links', async ({ page }) => {
    await page.goto('/');
    const list = page.getByRole('list', { name: 'Areas of life' });
    await expect(list.getByRole('listitem')).toHaveText(AREAS);
    await expect(list.getByRole('link')).toHaveCount(0);
  });

  test('shows the hero picture as one image that nothing in it can be focused or pressed', async ({
    page,
  }) => {
    await page.goto('/');
    const picture = page.getByRole('img', { name: /example: a coming up list/i });
    await expect(picture).toHaveCount(1);
    await expect(picture).toBeVisible();
    await expect(picture).toContainText('Passport');
    await expect(picture).toContainText('Documents · expires 14 Dec');
    await expect(picture).toContainText('Netflix renews in 3 days. Keep it?');
    await expect(
      picture.locator('a, button, input, select, textarea, [tabindex], [role="button"]'),
    ).toHaveCount(0);
  });

  test('has the site header and footer as shared pieces on every public page', async ({
    page,
  }) => {
    await page.goto('/');
    const header = page.getByRole('banner');
    await expect(header.getByRole('link', { name: 'Omniva' })).toHaveAttribute('href', '/');
    await expect(header.getByRole('link', { name: 'Sign in' })).toHaveAttribute(
      'href',
      /sign-in/,
    );
    const footer = page.getByRole('contentinfo');
    await expect(footer.getByText('A calm, private home for the important parts of your life.'))
      .toBeVisible();
    await expect(footer.getByText('© Omniva')).toBeVisible();

    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link', { name: 'Pricing' })
      .click();
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Pricing' }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(
      page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'FAQ' }),
    ).not.toHaveAttribute('aria-current', /.*/);
    await expect(page.getByRole('contentinfo')).toBeVisible();
  });

  test('reaches every public page from the footer', async ({ page }) => {
    for (const [name, url] of [
      ['Features', /\/features$/],
      ['How it works', /\/how-it-works$/],
      ['Pricing', /\/pricing$/],
      ['FAQ', /\/faq$/],
      ['Privacy', /\/privacy$/],
    ] as const) {
      await page.goto('/');
      await page.getByRole('navigation', { name: 'Footer' }).getByRole('link', { name }).click();
      await expect(page).toHaveURL(url);
    }
  });

  test('keeps the header targets at least 44px and the page inside the screen', async ({
    page,
  }) => {
    await page.goto('/');
    const links = page.getByRole('banner').getByRole('link');
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('keeps screenshots of the home page and a public page', async ({ page }, testInfo) => {
    await page.goto('/');
    await keepScreenshot(page, 'home', testInfo.project.name);
    await page.goto('/pricing');
    await keepScreenshot(page, 'public-page', testInfo.project.name);
  });
});
