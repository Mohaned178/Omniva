import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { appNav, moreButton, openAppLink, openMoreSheet } from './support/app-nav';
import { signUpAndEnterApp } from './support/session';

const MD_WIDTH = 768;
const AREA_NAMES = [
  'Documents & Files',
  'Assets & Possessions',
  'Subscriptions & Services',
  'Finance & Wealth',
  'Home Management',
  'Productivity',
  'Travel & Experiences',
  'Social & Relationships',
];

/** A new user with one note waiting in the Inbox and one vehicle in Assets & Possessions. */
async function signUpWithSomethingToCount(page: Page): Promise<string> {
  const email = await signUpAndEnterApp(page);
  await page.goto('/app/capture');
  await page.getByLabel('What do you want to remember?').fill('Garage quote for the car');
  await page.getByRole('button', { name: 'Add to Inbox' }).click();
  await expect(page.getByText('Added to your Inbox.')).toBeVisible();
  await page.goto('/app/records/new/vehicle');
  await page.getByLabel('Name').fill('Family car');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
  await page.goto('/app');
  return email;
}

async function boxOf(
  locator: Locator,
): Promise<{ x: number; y: number; width: number; height: number }> {
  const box = await locator.boundingBox();
  if (box === null) throw new Error('The element has no box on the page');
  return box;
}

test.describe('the app frame, on every size', () => {
  test('has exactly one navigation landmark, named for the app, and no accessibility violations', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await expect(page.getByRole('navigation')).toHaveCount(1);
    await expect(appNav(page)).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});

test.describe('the sidebar, on a tablet and a computer', () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? Infinity) < MD_WIDTH,
    'The sidebar shows from the medium width up',
  );

  test('lists Add, the search field, the main items, the areas with counts and the pinned bottom group', async ({
    page,
  }) => {
    const email = await signUpWithSomethingToCount(page);
    const nav = appNav(page);
    const add = page.getByRole('button', { name: 'Add', exact: true });
    const search = page.getByRole('search', { name: 'Search', exact: true });

    // Add, then the search field, then the navigation: the order down the sidebar.
    const [addBox, searchBox, navBox] = [await boxOf(add), await boxOf(search), await boxOf(nav)];
    expect(addBox.y).toBeLessThan(searchBox.y);
    expect(searchBox.y).toBeLessThan(navBox.y);

    // Main items, the areas in their order, then Activity and Settings. Quick add and
    // Search are no links of the list: Quick add is in the Add menu, Search is the field.
    await expect(nav.getByRole('link')).toHaveText([
      /^Overview$/,
      /^Inbox/,
      /^Calendar$/,
      /^Recurring$/,
      // The sidebar shows People for Social & Relationships; the link is still named in full.
      ...AREA_NAMES.map((name) => {
        const prefix = name === 'Social & Relationships' ? 'People, ' : '';
        return new RegExp(`^${prefix}${name}`);
      }),
      /^Activity$/,
      /^Settings$/,
    ]);

    // The Inbox shows how many captures wait; the area with a record shows its count.
    await expect(nav.getByRole('link', { name: /^Inbox/ })).toContainText('1');
    await expect(nav.getByRole('link', { name: /^Assets & Possessions/ })).toContainText('1');
    await expect(nav.getByRole('link', { name: /^Finance & Wealth/ })).not.toContainText(/\d/);

    // The current item is the one that is marked, and is filled.
    await expect(nav.getByRole('link', { name: 'Overview' })).toHaveAttribute(
      'aria-current',
      'page',
    );

    // The email and Sign out close the sidebar.
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();

    // Frame sizes from Figma: a 248px sidebar, a 210x44 Add button and a 210x45 search field.
    const sidebar = page.locator('aside');
    expect((await boxOf(sidebar)).width).toBe(248);
    expect(addBox.width).toBe(210);
    expect(addBox.height).toBe(44);
    expect(searchBox.width).toBe(210);
    expect(searchBox.height).toBe(45);

    await expectNoAccessibilityViolations(page);
  });

  test('the Add button opens the menu with Quick add and the record Types', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: /Quick add/ })).toBeVisible();
    await expect(menu.getByText('New record')).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await menu.getByRole('menuitem', { name: /Quick add/ }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Quick add');
  });

  test('the Add menu lists the Types people make, not the ones Omniva makes itself', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: 'New vehicle' })).toBeVisible();
    // A service and a disposal are made by logging one on an Item, never by adding from here.
    await expect(menu.getByRole('menuitem', { name: 'New maintenance' })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: 'New disposal' })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
  });

  test('the search field searches on Enter, and Ctrl K or Cmd K focuses it', async ({ page }) => {
    await signUpAndEnterApp(page);
    // The Overview has a search field of its own beside the sidebar's, each with its hint.
    const sidebarSearch = page.getByRole('searchbox', { name: 'Search', exact: true });
    const pageSearch = page.getByRole('searchbox', { name: 'Search your records' });
    await expect(page.locator('kbd', { hasText: 'Ctrl K' })).toHaveCount(2);

    // Ctrl K takes the page's own field when it has one, and only that one.
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Control+K');
    await expect(pageSearch).toBeFocused();
    await expect(sidebarSearch).not.toBeFocused();
    // The focused box has a visible ring, in ink: the field itself draws none inside its box.
    for (const field of [pageSearch, sidebarSearch]) {
      await field.focus();
      const box = field.locator('xpath=ancestor::form');
      await expect(box).toHaveCSS('outline-style', 'solid');
      await expect(box).toHaveCSS('outline-width', '3px');
      await expect(box).toHaveCSS('outline-color', 'rgb(43, 38, 32)');
    }
    await pageSearch.focus();

    await pageSearch.fill('passport');
    await pageSearch.press('Enter');
    await expect(page).toHaveURL(/\/app\/search\?q=passport$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Search');
    // Both the page's own field and the sidebar's field keep working side by side.
    await expect(page.getByLabel('What are you looking for?')).toHaveValue('passport');

    // Where the page has no field of its own, the sidebar's takes it.
    await page.getByRole('heading', { level: 1 }).click();
    await page.keyboard.press('Meta+K');
    await expect(sidebarSearch).toBeFocused();
    await expect(page.getByLabel('What are you looking for?')).not.toBeFocused();
  });
});

test.describe('the phone bar and its More sheet', () => {
  test.skip(
    ({ viewport }) => (viewport?.width ?? 0) >= MD_WIDTH,
    'The bottom bar shows below the medium width',
  );

  test('has five slots with Add in the centre, opens the Add menu upward, and More holds the rest', async ({
    page,
  }) => {
    const email = await signUpWithSomethingToCount(page);
    const nav = appNav(page);

    // Overview, Calendar, Add (the teal circle), Inbox, More: left to right.
    const slots = nav.locator('a:visible, button:visible');
    await expect(slots).toHaveText([/^Overview$/, /^Calendar$/, '', /^Inbox/, /^More$/]);
    await expect(slots.nth(2)).toHaveAccessibleName('Add');
    await expect(slots.nth(0)).toHaveAttribute('aria-current', 'page');

    // The bar sits along the bottom edge: 90px tall (60 of slots, 8 above, 20 below, a 2px line).
    const viewport = page.viewportSize();
    const navBox = await boxOf(nav);
    expect(navBox.height).toBeGreaterThanOrEqual(90);
    expect(Math.round(navBox.y + navBox.height)).toBe(viewport?.height);
    expect(navBox.x).toBe(0);
    expect(Math.round(navBox.width)).toBe(viewport?.width);
    const addBox = await boxOf(slots.nth(2));
    expect(addBox.width).toBe(52);
    expect(addBox.height).toBe(52);
    const centre = (await boxOf(slots.nth(2))).x + 26;
    expect(Math.abs(centre - (viewport?.width ?? 0) / 2)).toBeLessThan(1);

    // The sidebar's pieces are not shown on a phone.
    await expect(page.locator('kbd:visible', { hasText: 'Ctrl K' })).toHaveCount(0);

    // Add opens its menu above the bar.
    await slots.nth(2).click();
    const menu = page.getByRole('menu');
    await expect(menu.getByRole('menuitem', { name: /Quick add/ })).toBeVisible();
    expect((await boxOf(menu)).y + (await boxOf(menu)).height).toBeLessThanOrEqual(navBox.y);
    await expectNoAccessibilityViolations(page);
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();

    // More opens the sheet with the areas, Recurring, Activity, Digest, Settings and Sign out.
    const sheet = await openMoreSheet(page);
    for (const name of [...AREA_NAMES, 'Recurring', 'Activity', 'Digest', 'Settings']) {
      await expect(sheet.getByRole('link', { name })).toBeVisible();
    }
    await expect(sheet.getByText(email)).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Sign out', exact: true })).toBeVisible();
    await expect(sheet.getByRole('link', { name: /^Assets & Possessions/ })).toContainText('1');
    await expectNoAccessibilityViolations(page);

    // Choosing a destination closes the sheet and goes there.
    await sheet.getByRole('link', { name: 'Recurring' }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recurring');
    await expect(moreButton(page)).toBeVisible();
  });

  test('the search button in the top bar goes to the search page', async ({ page }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Search', exact: true }).click();
    await expect(page).toHaveURL(/\/app\/search$/);
  });

  test('the bar never covers the last control of a long page', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Settings');

    const lastControl = page
      .locator('main')
      .locator('a[href], button:not([disabled]), input:not([type="hidden"]), select, textarea')
      .last();
    await lastControl.focus();
    const barTop = (await boxOf(appNav(page))).y;
    const focused = await boxOf(lastControl);
    expect(focused.y + focused.height).toBeLessThanOrEqual(barTop);

    // And at the very end of the page there is room below the content as well.
    await page.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const lastBox = await boxOf(lastControl);
    expect(lastBox.y + lastBox.height).toBeLessThanOrEqual(barTop);
  });
});

test.describe('the notices at the top of every page', () => {
  test('the time zone prompt is a notice strip with its button and link', async ({ page }) => {
    await signUpAndEnterApp(page);
    const strip = page.locator('[data-slot="notice-strip"]');
    await expect(strip).toContainText('Reminders count days in');
    await expect(strip.getByRole('button', { name: /^Use / })).toBeVisible();
    await expect(strip.getByRole('link', { name: 'Choose another' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
  });
});
