import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { addInArea } from './support/area';
import { keepScreenshot } from './support/screenshot';
import { signUpAndEnterApp } from './support/session';

async function startNewVehicle(page: Page): Promise<void> {
  await openAppLink(page, 'Assets & Possessions');
  await addInArea(page, 'Add a vehicle');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a vehicle');
}

/** The tags the form holds so far, as the chips it shows. */
function tagChips(page: Page) {
  return page.getByRole('list', { name: 'Tags on this record' }).getByRole('listitem');
}

async function addTag(page: Page, text: string): Promise<void> {
  const input = page.getByLabel('Tags', { exact: true });
  await input.fill(text);
  await input.press('Enter');
}

test.describe('tags and custom fields', () => {
  test('a user adds tags and a custom field in the form, and sees them in Details', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await startNewVehicle(page);
    await page.getByLabel('Name').fill('Family car');

    // A tag is kept in lower case and once, however it was typed.
    await addTag(page, ' Family ');
    await addTag(page, 'car');
    await addTag(page, 'FAMILY');
    await expect(tagChips(page)).toHaveText(['family', 'car']);
    await expect(page.getByLabel('Tags', { exact: true })).toHaveValue('');

    // Adding a field brings a label and a value, and leaving a field empty is not an error.
    await page.getByRole('button', { name: 'Add a field' }).click();
    const first = page.getByRole('group', { name: 'Custom field 1' });
    await first.getByLabel('Label').fill('Parking space');
    await first.getByLabel('Value').fill('B-14');
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'new-vehicle-extras', testInfo.project.name);
    await page.getByRole('button', { name: 'Add a field' }).click();
    await expect(page.getByRole('group', { name: 'Custom field 2' })).toBeVisible();

    // A tag typed but not yet added is not lost on Save; the empty second field is dropped.
    await page.getByLabel('Tags', { exact: true }).fill('Garage');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('Tags');
    await expect(details).toContainText('family, car, garage');
    await expect(details).toContainText('Parking space');
    await expect(details).toContainText('B-14');
    // Custom fields are details, never dates.
    await expect(
      page.getByRole('region', { name: 'Important dates' }).getByText('Parking space'),
    ).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'record-with-tags', testInfo.project.name);
  });

  test('a user edits a record and finds its tags and fields there, and removes some', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNewVehicle(page);
    await page.getByLabel('Name').fill('Family car');
    await addTag(page, 'family');
    await addTag(page, 'car');
    await page.getByRole('button', { name: 'Add a field' }).click();
    const first = page.getByRole('group', { name: 'Custom field 1' });
    await first.getByLabel('Label').fill('Parking space');
    await first.getByLabel('Value').fill('B-14');
    await page.getByRole('button', { name: 'Add a field' }).click();
    const second = page.getByRole('group', { name: 'Custom field 2' });
    await second.getByLabel('Label').fill('Spare key');
    await second.getByLabel('Value').fill('Hall drawer');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Edit Family car');
    await expect(tagChips(page)).toHaveText(['family', 'car']);
    await expect(
      page.getByRole('group', { name: 'Custom field 1' }).getByLabel('Label'),
    ).toHaveValue('Parking space');
    await expect(
      page.getByRole('group', { name: 'Custom field 2' }).getByLabel('Value'),
    ).toHaveValue('Hall drawer');
    await expectNoAccessibilityViolations(page);

    // Removing one tag and the first field leaves the rest as they were.
    await page.getByRole('button', { name: 'Remove tag car' }).click();
    await expect(tagChips(page)).toHaveText(['family']);
    await page.getByRole('button', { name: 'Remove field 1' }).click();
    await expect(page.getByRole('group', { name: 'Custom field 1' }).getByLabel('Label')).toHaveValue(
      'Spare key',
    );
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');

    const details = page.getByRole('region', { name: 'Details' });
    await expect(details).toContainText('family');
    await expect(details).not.toContainText('family, car');
    await expect(details).not.toContainText('Parking space');
    await expect(details).toContainText('Spare key');
    await expect(details).toContainText('Hall drawer');

    // Removing every tag and field leaves the record with none.
    await page.getByRole('link', { name: 'Edit' }).click();
    await page.getByRole('button', { name: 'Remove tag family' }).click();
    await page.getByRole('button', { name: 'Remove field 1' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByRole('region', { name: 'Details' })).not.toContainText('Spare key');
    await expect(page.getByRole('region', { name: 'Details' })).not.toContainText('Tags');
  });

  test('a field needs both a label and a value, and two fields cannot share a label', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNewVehicle(page);
    await page.getByLabel('Name').fill('Family car');
    await page.getByRole('button', { name: 'Add a field' }).click();
    const first = page.getByRole('group', { name: 'Custom field 1' });
    await first.getByLabel('Label').fill('Parking space');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(first.getByText('Give the field a value.')).toBeVisible();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a vehicle');

    await first.getByLabel('Value').fill('B-14');
    await page.getByRole('button', { name: 'Add a field' }).click();
    const second = page.getByRole('group', { name: 'Custom field 2' });
    await second.getByLabel('Label').fill('parking SPACE');
    await second.getByLabel('Value').fill('C-2');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(second.getByText('Another field already has this label.')).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await second.getByLabel('Label').fill('Spare key');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Family car');
    await expect(page.getByRole('region', { name: 'Details' })).toContainText('Spare key');
  });
});
