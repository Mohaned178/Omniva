import { expect, test, type Locator, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink, openQuickAdd } from './support/app-nav';
import { addInArea } from './support/area';
import { dayFromToday } from './support/overview';
import { signUpAndEnterApp } from './support/session';

/** A real one-pixel PNG. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

/** Set SCREENSHOT_DIR to keep a picture of the screen, named for the device it ran on. */
async function keepScreenshot(page: Page, name: string, device: string): Promise<void> {
  const dir = process.env['SCREENSHOT_DIR'];
  if (dir === undefined) return;
  // As in Figma: a workspace with its time zone chosen (so no notice), Figma's desktop width,
  // and nothing focused or selected.
  const useTimeZone = page.getByRole('button', { name: /^Use / });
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

async function startNewSubscription(page: Page): Promise<void> {
  await openAppLink(page, 'Subscriptions & Services');
  await addInArea(page, 'Add a subscription');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a subscription');
}

/** The Week, Month, Year and Other… choice, apart from the reminder choice that also has Other…. */
function cycleChoices(page: Page) {
  return page.getByRole('radiogroup', { name: 'How often it renews' });
}

function allSubscriptions(page: Page) {
  return page.getByRole('region', { name: 'All subscriptions' });
}

test.describe('the record form', () => {
  test('the Remind me and Every choices keep to one row, or to two even rows when they cannot', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNewSubscription(page);
    await page.getByLabel('Next renewal').fill(dayFromToday(10));
    const rows = async (group: Locator): Promise<number[]> => {
      const tops = await group
        .getByRole('radio')
        .evaluateAll((radios) =>
          radios.map((radio) => Math.round(radio.getBoundingClientRect().top)),
        );
      const counts = new Map<number, number>();
      for (const top of tops) counts.set(top, (counts.get(top) ?? 0) + 1);
      return [...counts.values()];
    };
    const remindMe = page.getByRole('radiogroup', { name: 'Remind me' });
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect.poll(() => rows(remindMe)).toEqual([4]);
    await expect.poll(() => rows(cycleChoices(page))).toEqual([4]);
    await page.setViewportSize({ width: 360, height: 800 });
    await expect.poll(() => rows(remindMe)).toEqual([2, 2]);
    await expect.poll(() => rows(cycleChoices(page))).toEqual([2, 2]);
    await expectNoAccessibilityViolations(page);
  });

  test('a user who only knows the month asks for that choice, and finds it open when it is already set', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNewSubscription(page);
    await page.getByLabel('Name').fill('Domain name');
    await expect(page.getByLabel('How well do you know this date?')).toHaveCount(0);
    await page.getByRole('button', { name: 'Not sure of the exact day?' }).click();
    await page.getByLabel('How well do you know this date?').selectOption('month');
    await page.getByLabel('Next renewal').fill('2027-06');
    await expect(page.getByText(/sometime in June 2027/)).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Domain name');

    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByLabel('How well do you know this date?')).toHaveValue('month');
    await expect(page.getByRole('button', { name: 'Not sure of the exact day?' })).toHaveCount(0);
  });

  test('a user adds a subscription with a live preview, then edits it', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await startNewSubscription(page);
    const device = testInfo.project.name;

    await expect(
      page.getByText('Only the name is required. Everything else can wait.'),
    ).toBeVisible();
    await expect(page.getByRole('link', { name: 'Subscriptions', exact: true })).toBeVisible();
    for (const card of ['The basics', 'Dates and reminders', 'Extras', 'Preview', 'In a hurry?']) {
      await expect(page.getByRole('heading', { name: card })).toBeVisible();
    }
    // The Figma frame's "Notes" box is left out: records have no notes field.
    await expect(page.getByLabel('Notes')).toHaveCount(0);

    // The preview follows what is typed.
    const preview = page.getByRole('region', { name: 'Preview' });
    await expect(preview).toContainText('Your record');
    await page.getByLabel('Name').fill('Netflix');
    await page.getByLabel('Cost').fill('15.99');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByRole('radio', { name: 'Month' }).click();
    await expect(preview).toContainText('Netflix');
    await expect(preview).toContainText('€15.99 every month');
    await expect(preview).toContainText('Add the date and it will show on your Overview');

    // The date is said back in words, and Month brings the shorter reminder the Type suggests.
    await page.getByLabel('Next renewal').fill(dayFromToday(3));
    await expect(page.getByText(/^Renews in 3 days, on /)).toBeVisible();
    const remindMe = page.getByRole('radiogroup', { name: 'Remind me' });
    await expect(remindMe.getByRole('radio', { name: '3 days before (suggested)' })).toBeChecked();
    await expect(
      page.getByText(
        'Suggested for subscriptions: 3 days before, so there is time to cancel. You can change it any time.',
      ),
    ).toBeVisible();
    await expect(preview).toContainText('Reminder 3 days before');
    await expect(preview).toContainText('Omniva will remind you on');
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'new-subscription', device);

    await remindMe.getByRole('radio', { name: 'No reminder' }).click();
    await expect(preview).toContainText('No reminder is set.');
    // A time the segments do not name is chosen from a list, which Another time… opens.
    await expect(page.getByLabel('Another reminder time')).toHaveCount(0);
    await page.getByRole('button', { name: 'Another time…' }).click();
    await page.getByLabel('Another reminder time').selectOption({ label: '14 days before' });
    await expect(preview).toContainText('Reminder 14 days before');
    await expect(remindMe.getByRole('radio', { checked: true })).toHaveCount(0);
    await remindMe.getByRole('radio', { name: '1 week before' }).click();
    await expect(preview).toContainText('Reminder 7 days before');

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Netflix');
    await expect(page.getByText('Reminder: 7 days before')).toBeVisible();

    // The edit form starts with what was saved.
    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Edit Netflix');
    await expect(page.getByLabel('Name')).toHaveValue('Netflix');
    await expect(page.getByLabel('Cost')).toHaveValue('15.99');
    await expect(page.getByRole('radio', { name: 'Month' })).toBeChecked();
    await expect(
      page.getByRole('radiogroup', { name: 'Remind me' }).getByRole('radio', {
        name: '1 week before',
      }),
    ).toBeChecked();
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'edit-subscription', device);
    await page.getByLabel('Name').fill('Netflix Premium');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Netflix Premium');
    await expect(page.getByText('Reminder: 7 days before')).toBeVisible();
  });

  test('a user gives a cycle the segments do not name, from the list or a rule of their own', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNewSubscription(page);
    await page.getByLabel('Name').fill('Gym membership');
    await page.getByLabel('Cost').fill('120');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByLabel('Next renewal').fill(dayFromToday(20));

    // The segments are one choice for the keyboard: arrow keys move it, as in any radio group.
    await cycleChoices(page).getByRole('radio', { name: 'Month' }).focus();
    // The key is held until the choice moves: the group selects on a key that is still down.
    await page.keyboard.down('ArrowRight');
    await expect(cycleChoices(page).getByRole('radio', { name: 'Year' })).toBeChecked();
    await page.keyboard.up('ArrowRight');
    await page.keyboard.down('ArrowRight');
    await expect(cycleChoices(page).getByRole('radio', { name: 'Other…' })).toBeChecked();
    await page.keyboard.up('ArrowRight');
    await page.getByLabel('Another cycle').selectOption({ label: 'every 3 months' });
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gym membership');
    await openAppLink(page, 'Subscriptions & Services');
    await expect(allSubscriptions(page)).toContainText('€120 every 3 months');

    // Back in the form it is still under Other…, and can be given as any rule.
    await page.getByRole('link', { name: 'Gym membership' }).click();
    await page.getByRole('link', { name: 'Edit' }).click();
    await expect(cycleChoices(page).getByRole('radio', { name: 'Other…' })).toBeChecked();
    await expect(page.getByLabel('Another cycle')).toHaveValue('FREQ=MONTHLY;INTERVAL=3');
    await page.getByLabel('Another cycle').selectOption({ label: 'Custom…' });
    await page.getByLabel('Every', { exact: true }).fill('2');
    await page.getByLabel('Unit').selectOption({ label: 'weeks' });
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Gym membership');
    await openAppLink(page, 'Subscriptions & Services');
    await expect(allSubscriptions(page)).toContainText('€120 every 2 weeks');
  });

  test('a user drops files into the form and they are attached when it is saved', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    await startNewSubscription(page);
    await page.getByLabel('Name').fill('Broadband');
    await expect(page.getByText('Drop a file here, or choose one')).toBeVisible();
    await expect(page.getByText('PDF or image. Scanned for safety first.')).toBeVisible();
    await expect(page.getByText(/MB|limit/)).toHaveCount(0);

    // Chosen with the picker, then taken back out.
    await page.getByLabel('Drop a file here, or choose one').setInputFiles({
      name: 'wrong.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    const adding = page.getByRole('list', { name: 'Files you are adding' });
    await expect(adding).toContainText('wrong.png');
    await page.getByRole('button', { name: 'Remove wrong.png' }).click();
    await expect(adding).toHaveCount(0);

    // Dropped on the drop area, as with a mouse.
    const dataTransfer = await page.evaluateHandle(
      (bytes) => {
        const transfer = new DataTransfer();
        transfer.items.add(
          new File([new Uint8Array(bytes)], 'contract.png', { type: 'image/png' }),
        );
        return transfer;
      },
      [...PNG_BYTES],
    );
    await page.locator('[data-slot="file-drop"]').dispatchEvent('drop', { dataTransfer });
    await expect(adding).toContainText('contract.png');
    await expectNoAccessibilityViolations(page);

    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Broadband');
    await expect(page.getByRole('list', { name: 'Files on this record' })).toContainText(
      'contract.png',
    );
    await expect(page.getByRole('list', { name: 'History' })).toContainText('File attached by you');
  });

  test('a user sorts a capture into a record without retyping it, and its cycle is kept', async ({
    page,
  }, testInfo) => {
    await signUpAndEnterApp(page);
    await openQuickAdd(page);
    await page.getByLabel('What do you want to remember?').fill('Spotify family plan');
    await page.getByLabel('Take a photo').setInputFiles({
      name: 'receipt.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    const renewsOn = dayFromToday(20);
    await page.getByLabel('Is there a date? (optional)').fill(renewsOn);
    await page.getByRole('button', { name: 'Add to Inbox' }).click();
    await expect(page.getByText('Added to your Inbox.')).toBeVisible();

    await page.getByRole('link', { name: 'Open the Inbox' }).click();
    const capture = page
      .getByRole('list', { name: 'Captures waiting to be sorted' })
      .getByRole('listitem')
      .filter({ hasText: 'Spotify family plan' });
    await capture.getByLabel('Sort into').selectOption({ label: 'Subscription' });
    await capture.getByRole('link', { name: 'Sort' }).click();

    // What was captured is shown beside the form, and what it says is already filled in.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a subscription');
    const fromInbox = page.getByRole('region', { name: 'From your Inbox' });
    await expect(fromInbox).toContainText('Spotify family plan');
    await expect(fromInbox).toContainText('receipt.png');
    // The likely date is in the app's day wording ("28 Dec"), not the US order.
    await expect(fromInbox).toContainText(/Likely date: \d{1,2} [A-Z][a-z]{2}/);
    await expect(page.getByLabel('Name')).toHaveValue('Spotify family plan');
    await expect(page.getByLabel('Next renewal')).toHaveValue(renewsOn);
    await page.getByLabel('Cost').fill('16.99');
    await page.getByLabel('Currency').fill('EUR');
    await page.getByRole('radio', { name: 'Month' }).click();
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'sort-capture', testInfo.project.name);
    await page.getByRole('button', { name: 'Save', exact: true }).click();

    // The record has its files and its cycle, and the capture has left the Inbox.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Spotify family plan');
    await expect(page.getByRole('list', { name: 'Files on this record' })).toContainText(
      'receipt.png',
    );
    await openAppLink(page, 'Subscriptions & Services');
    await expect(allSubscriptions(page)).toContainText('€16.99 every month');
    await page.getByRole('link', { name: 'Inbox' }).first().click();
    await expect(page.getByText('Your Inbox is clear.')).toBeVisible();
  });
});
