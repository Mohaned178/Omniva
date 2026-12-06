import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { signUpAndEnterApp } from './support/session';

test.describe('finding things', () => {
  test('a user finds a record through what it is linked to, sees what is attached, and saves the search', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await page.getByRole('link', { name: 'Assets & Possessions' }).click();
    await page.getByRole('link', { name: 'Add a vehicle' }).click();
    await page.getByLabel('Name').fill('Family wagon');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family wagon');

    await page.getByRole('link', { name: 'Subscriptions & Services' }).click();
    await page.getByRole('link', { name: 'Add an insurance policy' }).click();
    await page.getByLabel('Name').fill('Cover plan');
    await page.getByRole('checkbox', { name: /Family wagon/ }).check();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cover plan');

    await page.getByRole('link', { name: 'Quick add' }).click();
    await page.getByLabel('What do you want to remember?').fill('Garage quote for the wagon');
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();

    await page.getByRole('link', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Search');
    await expectNoAccessibilityViolations(page);
    await page.getByLabel('What are you looking for?').fill('wagon');
    await page.getByRole('button', { name: 'Search', exact: true }).click();

    const results = page.getByRole('list', { name: 'Search results' });
    // Each result is a direct child; what is attached to it is listed inside.
    const hits = results.locator(':scope > li');
    // The car, the policy that is linked to it, and the note in the Inbox.
    await expect(hits).toHaveCount(3);
    await expect(hits.filter({ hasText: 'Vehicle' })).toContainText('Family wagon');
    const policy = hits.filter({ hasText: 'Insurance policy' });
    await expect(policy.getByRole('list', { name: 'Linked records' })).toContainText(
      'Family wagon',
    );
    await expect(results.getByText('Garage quote for the wagon')).toBeVisible();
    await expect(results.getByText('Waiting in your Inbox.')).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.getByLabel('Save this search as').fill('Wagon matters');
    await page.getByRole('button', { name: 'Save search' }).click();
    await expect(page.getByText('Search saved.')).toBeVisible();

    // The saved search runs again by name, from anywhere.
    await page.getByRole('link', { name: 'Overview' }).click();
    await page.getByRole('link', { name: 'Search', exact: true }).click();
    const saved = page.getByRole('list', { name: 'Your saved searches' });
    await saved.getByRole('link', { name: 'Wagon matters' }).click();
    await expect(page.getByLabel('What are you looking for?')).toHaveValue('wagon');
    await expect(hits).toHaveCount(3);

    await page.getByRole('button', { name: 'Delete the saved search Wagon matters' }).click();
    await expect(page.getByRole('list', { name: 'Your saved searches' })).toHaveCount(0);

    await page.getByLabel('What are you looking for?').fill('nonexistentthing');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByText('Nothing found for “nonexistentthing”.')).toBeVisible();
  });
});
