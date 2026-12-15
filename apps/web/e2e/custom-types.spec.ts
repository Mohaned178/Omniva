import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { appNav, moreButton, openAppLink, openMoreSheet } from './support/app-nav';
import { openNewMenu } from './support/area';
import { signUpAndEnterApp } from './support/session';

/** The number of "General" links the navigation offers: in the sidebar, or the phone's More sheet. */
async function generalLinkCount(page: Page): Promise<number> {
  if (await moreButton(page).isVisible()) {
    const sheet = await openMoreSheet(page);
    const count = await sheet.getByRole('link', { name: 'General' }).count();
    await page.keyboard.press('Escape');
    await expect(sheet).toBeHidden();
    return count;
  }
  return appNav(page).getByRole('link', { name: 'General' }).count();
}

/** Opens the builder from the Add menu, which holds it on every size. */
async function openBuilderFromAddMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Make your own type…' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Make your own type');
}

test.describe('making your own type', () => {
  test('a user makes a Bicycle in Assets with an important date, adds one, and finds it and its reminder', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Assets & Possessions');
    await openNewMenu(page);
    await page.getByRole('menuitem', { name: 'Make your own type…' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Make your own type');
    // The area the user came from is already chosen.
    await expect(page.getByLabel('Where should it live?')).toHaveValue('assets');
    await expectNoAccessibilityViolations(page);

    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Bicycle');
    await page.getByRole('button', { name: 'Add a detail' }).click();
    const detail = page.getByRole('group', { name: 'Detail 1' });
    await detail.getByLabel('Detail name').fill('Bought on');
    await detail.getByLabel('Kind of detail').selectOption('date');
    await detail.getByRole('switch', { name: 'This is an important date' }).click();
    // A reminder a week before is chosen for it, and can be changed here.
    const remindMe = detail.getByRole('radiogroup', { name: 'Remind me' });
    await expect(remindMe.getByRole('radio', { name: '1 week before' })).toBeChecked();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Make this type' }).click();

    // The first one of the new type is added at once.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Bicycle');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Commuter bike');
    await page.getByLabel('Bought on').fill('2027-09-01');
    await expect(
      page.getByRole('radiogroup', { name: 'Remind me' }).getByRole('radio', {
        name: '1 week before',
      }),
    ).toBeChecked();
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Commuter bike');
    await expect(page.getByText('Bicycle · Owned', { exact: true })).toBeVisible();
    await expect(page.getByText('Reminder 1 week before', { exact: true })).toBeVisible();

    await openAppLink(page, 'Assets & Possessions');
    await expect(page.getByRole('link', { name: 'Commuter bike' })).toHaveCount(1);
    await openNewMenu(page);
    await expect(page.getByRole('menuitem', { name: 'Add Bicycle' })).toBeVisible();
  });

  test('asks for a name, and keeps a detail’s name to once', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openBuilderFromAddMenu(page);

    await page.getByRole('button', { name: 'Add a detail' }).click();
    await page.getByRole('button', { name: 'Add a detail' }).click();
    await page.getByRole('group', { name: 'Detail 1' }).getByLabel('Detail name').fill('Size');
    await page.getByRole('group', { name: 'Detail 2' }).getByLabel('Detail name').fill(' size ');
    await page.getByRole('button', { name: 'Make this type' }).click();

    await expect(page.getByText('Give it a name.')).toBeVisible();
    // From the Add menu no area is chosen for the user, so one is asked for.
    await expect(page.getByText('Choose where this type lives.')).toBeVisible();
    await expect(page.getByText('Two details can’t have the same name.')).toBeVisible();
    await expect(page).toHaveURL(/\/app\/types\/new/);
    await page.getByRole('button', { name: 'Remove detail 2' }).click();
    await expect(page.getByRole('group', { name: 'Detail 2' })).toHaveCount(0);
  });
});

test.describe('a type’s name', () => {
  /** Fills the builder with a name and an area, and makes the type. */
  async function makeType(page: Page, name: string): Promise<void> {
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill(name);
    await page.getByLabel('Where should it live?').selectOption('assets');
    await page.getByRole('button', { name: 'Make this type' }).click();
  }

  test('is refused on the name field when another type of yours has it, in any case', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await openBuilderFromAddMenu(page);
    await makeType(page, 'Camera');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Camera');

    await openBuilderFromAddMenu(page);
    await makeType(page, 'camera');
    const name = page.getByRole('textbox', { name: 'Name', exact: true });
    await expect(
      page.getByText('You already have a Type called camera. Choose another name.'),
    ).toBeVisible();
    await expect(name).toHaveAttribute('aria-invalid', 'true');
    await expect(name).toBeFocused();
    await expect(page).toHaveURL(/\/app\/types\/new/);
    await expectNoAccessibilityViolations(page);

    // Another name goes through, and the message does not outlast the name it was about.
    await name.fill('Tripod');
    await expect(page.getByText(/You already have a Type called/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Make this type' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Tripod');
  });

  test('is refused when a built-in type has it', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openBuilderFromAddMenu(page);
    await makeType(page, 'Passport');

    await expect(
      page.getByText('You already have a Type called Passport. Choose another name.'),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/app\/types\/new/);
  });
});

test.describe('the General area', () => {
  test('appears once a type made there has a record, and lists it', async ({ page }) => {
    await signUpAndEnterApp(page);
    expect(await generalLinkCount(page)).toBe(0);
    await page.goto('/app/general');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('General');
    await expect(page.getByText('Nothing here yet.')).toBeVisible();

    await openBuilderFromAddMenu(page);
    // Nothing is chosen for the user: the area is asked for, and General is their choice.
    const area = page.getByLabel('Where should it live?');
    await expect(area).toHaveValue('');
    await expect(area.getByRole('option').first()).toHaveText('Choose where it lives');
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Warranty claim');
    await page.getByRole('button', { name: 'Make this type' }).click();
    await expect(page.getByText('Choose where this type lives.')).toBeVisible();
    await expect(page).toHaveURL(/\/app\/types\/new/);
    await area.selectOption('general');
    await page.getByLabel('What kind of thing is it?').selectOption('note');
    await page.getByRole('button', { name: 'Make this type' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add Warranty claim');
    // The type alone does not bring the area into the navigation.
    expect(await generalLinkCount(page)).toBe(0);
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Washing machine claim');
    await page.getByRole('button', { name: 'Save' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Washing machine claim');

    expect(await generalLinkCount(page)).toBe(1);
    await openAppLink(page, 'General');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('General');
    await expect(page.getByRole('link', { name: 'Washing machine claim' })).toHaveCount(1);
    await expect(page.getByText('1 record', { exact: true })).toBeVisible();
    await expectNoAccessibilityViolations(page);

    await page.goto('/app');
    await expect(
      page.getByRole('region', { name: 'Your areas' }).getByText('General').first(),
    ).toBeVisible();

    // The Calendar's area filter offers General now that it has a record.
    await page.goto('/app/calendar');
    // The page lays its filters out as a select from 768 px and as pills below it.
    const isPhone = (page.viewportSize()?.width ?? 0) < 768;
    if (!isPhone) {
      await expect(
        page
          .getByRole('combobox', { name: 'Area', exact: true })
          .getByRole('option', { name: 'General' }),
      ).toHaveCount(1);
    } else {
      await expect(
        page.getByRole('group', { name: 'Area', exact: true }).getByRole('button', {
          name: 'General',
        }),
      ).toBeVisible();
    }
  });
});
