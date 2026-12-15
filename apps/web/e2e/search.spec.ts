import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';
import { openAppLink, openQuickAdd } from './support/app-nav';
import { addInArea } from './support/area';
import { keepScreenshot } from './support/screenshot';

test.describe('finding things', () => {
  test('a user finds a record through what it is linked to, sees what is attached, and saves the search', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family wagon');
    await page.getByLabel('Tags', { exact: true }).fill('Estate');
    await page.getByLabel('Tags', { exact: true }).press('Enter');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family wagon');

    await openAppLink(page, 'Subscriptions & Services');
    await addInArea(page, 'Add an insurance policy');
    await page.getByLabel('Name').fill('Cover plan');
    await page.getByRole('checkbox', { name: /Family wagon/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cover plan');

    await openQuickAdd(page);
    await page.getByLabel('What do you want to remember?').fill('Garage quote for the wagon');
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();

    await page.goto('/app/search');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Search');
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('What are you looking for?').fill('wagon');
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    const results = page.getByRole('list', { name: 'Search results' });
    // Each result is a direct child; what is attached to it is listed inside.
    const hits = results.locator(':scope > li');
    // The car, the policy that is linked to it, and the note in the Inbox.
    await expect(hits).toHaveCount(3);
    // The results sit in a card that counts them, and each result is a row that leads on.
    await expect(
      page.getByRole('heading', { level: 2, name: '3 results for “wagon”' }),
    ).toBeVisible();
    const car = hits.filter({ hasText: 'Vehicle' });
    await expect(car).toContainText('Family wagon');
    await expect(car).toContainText('Assets');
    await expect(car).toContainText('estate');
    await expect(car.getByRole('link').first()).toHaveAttribute('href', /\/app\/records\//);
    const policy = hits.filter({ hasText: 'Insurance policy' });
    await expect(policy.getByRole('list', { name: 'Linked records' })).toContainText(
      'Family wagon',
    );
    await expect(results.getByText('Garage quote for the wagon')).toBeVisible();
    await expect(results.getByText('Waiting in your Inbox.')).toBeVisible();
    await expect(
      hits.filter({ hasText: 'Waiting in your Inbox.' }).getByRole('link').first(),
    ).toHaveAttribute('href', '/app/inbox');
    await expectNoAccessibilityViolations(page);

    await page.getByLabel('Save this search as').fill('Wagon matters');
    await page.getByRole('button', { name: 'Save search' }).click();
    await expect(page.getByText('Search saved.')).toBeVisible();
    await expect(page.getByRole('list', { name: 'Your saved searches' })).toContainText(
      'Wagon matters',
    );
    await keepScreenshot(page, 'search-results', testInfo.project.name);

    // The saved search runs again by name, from anywhere.
    await page.getByRole('link', { name: 'Overview' }).click();
    await page.goto('/app/search');
    const saved = page.getByRole('list', { name: 'Your saved searches' });
    await saved.getByRole('link', { name: 'Wagon matters' }).click();
    await expect(page.getByLabel('What are you looking for?')).toHaveValue('wagon');
    await expect(hits).toHaveCount(3);

    await page.getByRole('button', { name: 'Delete the saved search Wagon matters' }).click();
    await expect(page.getByRole('list', { name: 'Your saved searches' })).toHaveCount(0);

    // An archived record is still found, and says so.
    await hits.filter({ hasText: 'Insurance policy' }).getByRole('link').first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cover plan');
    await page.getByRole('button', { name: 'Archive' }).click();
    await expect(page.getByText('Archived', { exact: true })).toBeVisible();
    await page.goto('/app/search?q=wagon');
    await expect(hits.filter({ hasText: 'Insurance policy' })).toContainText('Archived');

    await page.getByLabel('What are you looking for?').fill('nonexistentthing');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('Nothing found for “nonexistentthing”.')).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'search-empty', testInfo.project.name);
  });

  test('a user finds a plate with a hyphen by the whole plate and by its digits', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await addInArea(page, 'Add a vehicle');
    await page.getByLabel('Name').fill('Family wagon');
    await page.getByLabel('Registration number').fill('ABC-1234');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family wagon');

    const hits = page.getByRole('list', { name: 'Search results' }).locator(':scope > li');
    for (const typed of ['ABC-1234', '1234', 'abc1234']) {
      await page.goto('/app/search');
      await page.getByLabel('What are you looking for?').fill(typed);
      await page.getByRole('button', { name: 'Search', exact: true }).click();
      await expect(hits).toHaveCount(1);
      await expect(hits).toContainText('Family wagon');
    }
    await keepScreenshot(page, 'search-plate', testInfo.project.name);
  });
});
