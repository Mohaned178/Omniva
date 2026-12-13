import { expect, test, type Page } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { openAppLink } from './support/app-nav';
import { PASSWORD, signUpAndEnterApp } from './support/session';
import { dayFromToday } from './support/days';
import { createRecordViaApi } from './support/records-api';

const WHITE = 'rgb(255, 255, 255)';

/** Where print-media pictures are kept, when asked for. */
async function keepPrintPicture(page: Page, name: string): Promise<void> {
  const dir = process.env['SCREENSHOT_DIR'];
  if (dir === undefined) return;
  await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
}

async function expectPrintPaper(page: Page): Promise<void> {
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('aside')).toBeHidden();
  await expect(page.getByRole('navigation')).toHaveCount(0);
  const body = await page.evaluate(() => {
    const style = getComputedStyle(document.body);
    return { color: style.backgroundColor, image: style.backgroundImage };
  });
  expect(body).toEqual({ color: WHITE, image: 'none' });
}

test.describe('Print', () => {
  test('the record page and Recurring print on white paper with links written out', async ({
    page,
  }) => {
    await signUpAndEnterApp(page);
    const id = await createRecordViaApi(page, {
      typeKey: 'vehicle',
      title: 'Toyota Corolla',
      fields: { registrationNumber: 'AB12 CDE' },
    });
    await page.goto(`/app/records/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Toyota Corolla');
    await expectPrintPaper(page);
    await expect(page.getByRole('list', { name: 'Jump to' })).toBeHidden();
    await expect(page.getByRole('link', { name: 'Edit' })).toBeHidden();
    const breadcrumb = page.getByRole('list', { name: 'Breadcrumbs' }).getByRole('link').first();
    const href = (await breadcrumb.getAttribute('href')) ?? '';
    const written = await breadcrumb.evaluate((el) => getComputedStyle(el, '::after').content);
    expect(written).toContain(`${new URL(page.url()).origin}${href}`);
    await keepPrintPicture(page, `record-print`);

    await page.emulateMedia({ media: 'screen' });
    await openAppLink(page, 'Recurring', { exact: true });
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Recurring');
    await expectPrintPaper(page);
    await keepPrintPicture(page, `recurring-print`);
  });

  test('a trip prints on white paper without its controls', async ({ page }) => {
    await signUpAndEnterApp(page);
    const id = await createRecordViaApi(page, {
      typeKey: 'trip',
      title: 'Lisbon, March 2027',
      fields: {
        destination: 'Portugal',
        startsOn: dayFromToday(30),
        endsOn: dayFromToday(34),
      },
    });
    await page.goto(`/app/records/${id}`);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Lisbon, March 2027');
    await expectPrintPaper(page);
    await expect(page.getByRole('link', { name: 'Edit' })).toBeHidden();
    await keepPrintPicture(page, 'trip-print');
  });

  test('the recovery codes have a Print codes button, and print alone', async ({ page }) => {
    await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    const security = page.getByRole('region', { name: 'Sign-in and security' });
    await security.getByRole('button', { name: 'Turn on two-factor sign-in' }).click();
    const proof = security.getByRole('form', { name: 'Turn on two-factor sign-in' });
    await proof.getByLabel('Current password').fill(PASSWORD);
    await proof.getByRole('button', { name: 'Continue' }).click();
    const codes = security.getByRole('group', { name: 'Your recovery codes' });
    await expect(codes).toBeVisible();
    await expect(security.getByRole('button', { name: 'Print codes' })).toBeVisible();
    await expectNoAccessibilityViolations(page);
    await keepPrintPicture(page, `recovery-codes-screen-${test.info().project.name}`);

    // The button marks the page as printing only the codes, calls print, and clears the mark
    // once the browser says printing is over.
    await page.evaluate(() => {
      const printedWith: (string | null)[] = [];
      Object.assign(window, { printedWith });
      window.print = () => {
        printedWith.push(document.documentElement.getAttribute('data-printing'));
      };
    });
    await security.getByRole('button', { name: 'Print codes' }).click();
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { printedWith: unknown }).printedWith))
      .toEqual(['recovery-codes']);
    await page.evaluate(() => {
      window.dispatchEvent(new Event('afterprint'));
    });
    await expect(page.locator('html')).not.toHaveAttribute('data-printing', /.*/);

    await page.emulateMedia({ media: 'print' });
    await page.evaluate(() => {
      document.documentElement.setAttribute('data-printing', 'recovery-codes');
    });
    await expect(codes).toBeVisible();
    await expect(codes.getByRole('listitem')).toHaveCount(10);
    await expect(page.getByRole('heading', { level: 1 })).toBeHidden();
    await expect(page.getByText('Save these somewhere safe now')).toBeHidden();
    await expect(page.locator('aside')).toBeHidden();
    await keepPrintPicture(page, `recovery-codes-print`);
  });
});
