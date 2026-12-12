import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { expectNoSidewaysScroll } from './support/layout';
import { keepScreenshot } from './support/screenshot';
import { signUpAndVerify } from './support/session';
import { openAppLink } from './support/app-nav';
import { expectOnOverview, shortDayWording } from './support/overview';
import { dayFromToday } from './support/days';

/** A real one-pixel PNG. */
const PNG_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==',
  'base64',
);

test.describe('first session', () => {
  test('reports its steps for measurement, and nothing the user wrote', async ({ page }) => {
    const reported: unknown[] = [];
    page.on('request', (request) => {
      if (request.url().endsWith('/v1/product-events')) reported.push(request.postDataJSON());
    });

    await signUpAndVerify(page);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Before you add anything');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('button', { name: 'Skip this question' }).click();
    await page.goto('/app/welcome');
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('link', { name: 'Finish later' }).click();
    await expect(page).toHaveURL(/\/app$/);

    await expect.poll(() => reported).toContainEqual({ name: 'first-session-ended' });
    expect(reported).toContainEqual({ name: 'first-session-started' });
    expect(reported).toContainEqual({ name: 'starting-point-chosen', startingPoint: 'none' });
  });

  test('a new user goes from sign-up to an Overview with real dates and a working connection', async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page);

    // The privacy promise comes before anything can be entered: four promises as ticked rows,
    // and the step it is in the flow.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Before you add anything');
    await expect(page.getByText('Get started · step 1 of 3')).toBeVisible();
    await expect(page.getByText('We never sell your data or show you ads.')).toBeVisible();
    await expect(page.getByRole('main').getByRole('listitem')).toContainText([
      'Your records are yours. We never sell your data or show you ads.',
      'We never use your data to train AI models.',
      'Nothing is shared unless you share it.',
      'You can export everything, anytime.',
    ]);
    await expect(page.getByLabel('Name')).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'welcome-promise', testInfo.project.name);
    await page.getByRole('button', { name: 'Continue' }).click();

    // What brought them here is optional and decides which questions come first.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Step 2 · What brought you here?',
    );
    await expect(page.getByRole('button', { name: 'What am I paying for?' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Getting organized' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Upcoming trip' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Skip this question' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'welcome-starting-point', testInfo.project.name);
    await page.getByRole('button', { name: 'My car / my things' }).click();

    // Each question asks for one thing and the one date that matters, and says what reminder
    // Omniva will set, which can be changed.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('What car do you drive?');
    await expect(page.getByText('Question 1 of 6')).toBeVisible();
    await expect(page.getByText('Get started · step 3 of 3')).toBeVisible();
    await page.getByLabel('Name').fill('Family car');
    await page.getByLabel('Next inspection due').fill(dayFromToday(60));
    await expect(page.getByLabel('Remind me')).toHaveValue('30');
    await expect(page.getByText('Omniva will remind you 30 days before')).toBeVisible();
    await page.getByLabel('Remind me').selectOption({ label: '14 days before' });
    await expect(page.getByText('Omniva will remind you 14 days before')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'welcome-question', testInfo.project.name);
    await page.getByRole('button', { name: 'Save and continue' }).click();

    // The insurance asks in plain words whether it is for the car just added.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Who insures it?');
    await expect(page.getByText('Question 2 of 6')).toBeVisible();
    await page.getByLabel('Name').fill('Car insurance');
    await page.getByLabel('Renews on').fill(dayFromToday(120));
    await expect(page.getByText('Is this insurance for your car?')).toBeVisible();
    // Omniva suggests; the user decides, so nothing is ticked beforehand.
    await expect(page.getByRole('checkbox', { name: /Family car/ })).not.toBeChecked();
    await page.getByRole('checkbox', { name: /Family car/ }).check();
    await expectNoAccessibilityViolations(page);
    await page.getByRole('button', { name: 'Save and continue' }).click();

    // Any question can be skipped, and one that is skipped makes nothing.
    for (const number of [3, 4, 5, 6]) {
      await expect(page.getByText(`Question ${String(number)} of 6`)).toBeVisible();
      await page.getByRole('button', { name: 'Skip this one' }).click();
    }

    // A document is optional, and goes to the Inbox when given.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a document?');
    await page.getByLabel('Choose a photo or file').setInputFiles({
      name: 'insurance-card.png',
      mimeType: 'image/png',
      buffer: PNG_BYTES,
    });
    await expect(page.getByRole('status').filter({ hasText: 'insurance-card.png' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'welcome-document', testInfo.project.name);
    await page.getByRole('link', { name: 'Go to my Overview' }).click();

    // The Overview shows real dates, and only the areas that were used.
    await expect(page).toHaveURL(/\/app$/);
    await expectOnOverview(page);
    const areas = page.getByRole('region', { name: 'Your areas' });
    await expect(areas.getByRole('heading', { name: 'Assets & Possessions' })).toBeVisible();
    await expect(areas.getByRole('heading', { name: 'Subscriptions & Services' })).toBeVisible();
    await expect(areas).toContainText(`Next: Family car, ${shortDayWording(dayFromToday(60))}`);
    await expect(areas.getByRole('heading', { name: 'Travel & Experiences' })).toHaveCount(0);
    await expect(areas.getByRole('heading', { name: 'Home Management' })).toHaveCount(0);
    await expectNoAccessibilityViolations(page);

    // The connection the user confirmed is there on the policy's page.
    await areas.getByRole('link', { name: 'Subscriptions & Services' }).click();
    // The policy is listed with the records and again among the important dates.
    await page.getByRole('link', { name: 'Car insurance' }).first().click();
    const linksSection = page.getByRole('region', { name: 'Connected', exact: true });
    await expect(linksSection.getByRole('listitem')).toHaveText([
      /Family car\s*Assets · covered by this insurance policy/,
    ]);
  });

  // Every question of every Starting point makes a real record, and at least one connection
  // is offered and made in plain words, whichever way the user came.
  const ANSWERS: Record<string, readonly { name: string; dateLabel: string }[]> = {
    'What am I paying for?': [
      { name: 'Netflix', dateLabel: 'Renews on' },
      { name: 'Spotify', dateLabel: 'Renews on' },
      { name: 'Home insurance', dateLabel: 'Renews on' },
      { name: 'Climbing gym', dateLabel: 'Renews on' },
      { name: 'Home internet', dateLabel: 'Next bill on' },
      { name: 'Flat rent', dateLabel: 'Next payment on' },
    ],
    'My car / my things': [
      { name: 'Family car', dateLabel: 'Next inspection due' },
      { name: 'Car insurance', dateLabel: 'Renews on' },
      { name: 'Driving licence', dateLabel: 'Expires on' },
      { name: 'Washing machine', dateLabel: 'Warranty ends on' },
      { name: 'Laptop', dateLabel: 'Warranty ends on' },
      { name: 'Contents insurance', dateLabel: 'Renews on' },
    ],
    'Getting organized': [
      { name: 'Passport', dateLabel: 'Expires on' },
      { name: 'Driving licence', dateLabel: 'Expires on' },
      { name: 'Family car', dateLabel: 'Next inspection due' },
      { name: 'Car insurance', dateLabel: 'Renews on' },
      { name: 'Netflix', dateLabel: 'Renews on' },
      { name: 'Phone contract', dateLabel: 'Ends on' },
    ],
    'Upcoming trip': [
      { name: 'Lisbon in spring', dateLabel: 'Starts on' },
      { name: 'Passport', dateLabel: 'Expires on' },
      { name: 'ID card', dateLabel: 'Expires on' },
      { name: 'Travel insurance', dateLabel: 'Renews on' },
      { name: 'Driving licence', dateLabel: 'Expires on' },
      { name: 'Book the hotel', dateLabel: 'Due on' },
    ],
  };
  for (const [choice, answers] of Object.entries(ANSWERS)) {
    test(`a new user answers every question and connects something (${choice})`, async ({
      page,
    }) => {
      await signUpAndVerify(page);
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('button', { name: choice, exact: true }).click();

      let connected: string | undefined;
      for (const [index, { name, dateLabel }] of answers.entries()) {
        await expect(page.getByText(`Question ${String(index + 1)} of 6`)).toBeVisible();
        await page.getByLabel('Name').fill(name);
        await page.getByLabel(dateLabel).fill(dayFromToday(100 + index));
        // Omniva asks and the user decides: the first suggestion offered is ticked.
        const offered = page.getByRole('checkbox');
        if ((await offered.count()) > 0) {
          await offered.first().check();
          connected ??= name;
        }
        await page.getByRole('button', { name: 'Save and continue' }).click();
      }
      expect(connected).toBeDefined();

      await page.getByRole('link', { name: 'Go to my Overview' }).click();
      await expectOnOverview(page);
      await expectNoAccessibilityViolations(page);
      await openAppLink(page, 'Recurring', { exact: true });
      await page
        .getByRole('link', { name: connected ?? '' })
        .first()
        .click();
      const linksSection = page.getByRole('region', { name: 'Connected', exact: true });
      await expect(linksSection.getByRole('listitem')).toHaveText([/covered by this/]);
    });
  }

  // Whatever brought them here, the questions are 5–8, each can be skipped, and each has its words.
  for (const choice of [
    'What am I paying for?',
    'My car / my things',
    'Getting organized',
    'Upcoming trip',
    undefined,
  ]) {
    test(`a new user can skip every question and the document (${choice ?? 'no starting point'})`, async ({
      page,
    }) => {
      await signUpAndVerify(page);
      await page.getByRole('button', { name: 'Continue' }).click();
      await page.getByRole('button', { name: choice ?? 'Skip this question', exact: true }).click();

      // With no starting point, the questions are those for getting organized.
      await expect(page.getByText('Question 1 of 6')).toBeVisible();
      for (let number = 1; number <= 6; number += 1) {
        await expect(page.getByText(`Question ${String(number)} of 6`)).toBeVisible();
        await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(/firstSession./);
        await page.getByRole('button', { name: 'Skip this one' }).click();
      }
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Add a document?');
      await page.getByRole('link', { name: 'Go to my Overview' }).click();

      await expectOnOverview(page);
      await expect(
        page.getByText('Add your first record and its area will appear here.'),
      ).toBeVisible();
      // Nothing was made, so the first session is still on offer.
      await page.getByRole('link', { name: 'Start the first session' }).click();
      await expect(page.getByRole('heading', { level: 1 })).toHaveText('Before you add anything');
    });
  }

  test('a new user with a spreadsheet imports it instead of retyping it', async ({
    page,
  }, testInfo) => {
    await signUpAndVerify(page);
    await page.getByRole('link', { name: 'I already have a spreadsheet' }).click();

    // Step one is a card of its own; the steps after it wait for a checked file.
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Import a spreadsheet');
    await expect(page.getByRole('heading', { level: 2, name: '1. Choose the file' })).toBeVisible();
    await expect(page.getByRole('heading', { name: '2. What each column fills in' })).toHaveCount(
      0,
    );
    await expect(page.getByText('Ready', { exact: true })).toHaveCount(0);
    await expectNoSidewaysScroll(page);
    await keepScreenshot(page, 'import-form', testInfo.project.name);
    await page.getByLabel('What is in it?').selectOption({ label: 'Subscription' });
    await page.getByLabel('Spreadsheet file').setInputFiles({
      name: 'subscriptions.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        `Name,Renews on\nNetflix,${dayFromToday(40)}\nSpotify,${dayFromToday(70)}\nBroken,not a date\n`,
      ),
    });
    await page.getByRole('button', { name: 'Check the file' }).click();

    // The columns are matched from their headings, and the user sees what would happen.
    await expect(page.getByRole('heading', { name: '2. What each column fills in' })).toBeVisible();
    await expect(page.getByLabel('Column “Name” fills')).toHaveValue('title');
    await expect(page.getByLabel('Column “Renews on” fills')).toHaveValue('renewsOn');
    await expect(page.getByText('2 of 3 rows are ready to import.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Rows that will be skipped' })).toBeVisible();
    await expect(page.getByText('Row 4: Renews on is not a date')).toBeVisible();
    // The card that holds the import button says what is ready, and how to take it back.
    const ready = page.getByRole('region', { name: 'Ready' });
    await expect(ready.getByRole('button', { name: 'Import 2 rows' })).toBeVisible();
    await expect(
      ready.getByText(
        'Changed your mind later? You can undo the whole import on the Activity page.',
      ),
    ).toBeVisible();
    // On a wide screen the ready card stands beside the steps, on a phone below them.
    const readyBox = await ready.boundingBox();
    const fileBox = await page.getByRole('region', { name: '1. Choose the file' }).boundingBox();
    if (readyBox === null || fileBox === null) throw new Error('A card is not on the page');
    if ((page.viewportSize()?.width ?? 0) >= 1280) {
      expect(readyBox.x).toBeGreaterThan(fileBox.x + fileBox.width);
    } else {
      expect(readyBox.y).toBeGreaterThan(fileBox.y + fileBox.height);
    }
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'import-columns', testInfo.project.name);
    await ready.getByRole('button', { name: 'Import 2 rows' }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Import done');
    await expect(page.getByRole('status').filter({ hasText: 'Imported 2 records' })).toBeVisible();
    await expect(page.getByText('1 row was skipped.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Activity page.' })).toBeVisible();
    await expectNoSidewaysScroll(page);
    await expectNoAccessibilityViolations(page);
    await keepScreenshot(page, 'import-done', testInfo.project.name);
    await page.getByRole('link', { name: 'Go to my Overview' }).click();
    const areas = page.getByRole('region', { name: 'Your areas' });
    await expect(areas.getByRole('heading', { name: 'Subscriptions & Services' })).toBeVisible();
    await expect(areas).toContainText('2 records');
  });
});
