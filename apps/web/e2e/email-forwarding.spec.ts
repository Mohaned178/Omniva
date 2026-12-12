import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { expectNoAccessibilityViolations } from './support/accessibility';
import { linkIn } from './support/mail';
import { PASSWORD, signUpAndEnterApp } from './support/session';
import { openAppLink } from './support/app-nav';

const VERIFICATION_SUBJECT = 'Confirm this address for forwarding to Omniva';

test.describe('Email forwarding', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('a user copies their address, makes a new one after confirming, and adds, verifies and removes a sender', async ({
    page,
  }) => {
    const email = await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');

    const card = page.getByRole('region', { name: 'Email forwarding' });
    await expect(card).toContainText('They land in your Inbox.');
    const address = card.getByTestId('forwarding-address');
    await expect(address).toContainText('@');
    const first = (await address.textContent()) ?? '';

    await card.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(card.getByRole('status').filter({ hasText: 'Address copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(first);

    // The sign-in address is always accepted and cannot be removed.
    const senders = card.getByRole('list', { name: 'Verified senders' });
    await expect(senders.getByRole('listitem').filter({ hasText: email })).toContainText(
      'Your sign-in address',
    );
    await expect(senders.getByRole('button', { name: `Remove ${email}` })).toHaveCount(0);

    // A new address asks first, and keeping the old one changes nothing.
    await card.getByRole('button', { name: 'Make a new address' }).click();
    const dialog = page.getByRole('dialog', { name: 'Make a new address?' });
    await expect(dialog).toContainText('stops working at once');
    await dialog.getByRole('button', { name: 'Keep this address' }).click();
    await expect(dialog).toBeHidden();
    await expect(address).toHaveText(first);

    await card.getByRole('button', { name: 'Make a new address' }).click();
    await page
      .getByRole('dialog', { name: 'Make a new address?' })
      .getByRole('button', { name: 'Yes, make a new address' })
      .click();
    await expect(address).not.toHaveText(first);
    await expectNoAccessibilityViolations(page);

    // A sender is added, waits for its link, and is verified by following it.
    const sender = `${randomUUID()}@example.test`;
    await card.getByLabel('Add a sender').fill('not an address');
    await card.getByRole('button', { name: 'Add sender' }).click();
    await expect(card).toContainText('Enter an email address, like name@example.com.');
    await card.getByLabel('Add a sender').fill(sender);
    await card.getByRole('button', { name: 'Add sender' }).click();
    await expect(card.getByRole('status').filter({ hasText: `to ${sender}` })).toBeVisible();
    const pending = senders.getByRole('listitem').filter({ hasText: sender });
    await expect(pending).toContainText('Waiting for confirmation');

    await page.goto(await linkIn(sender, VERIFICATION_SUBJECT, '/verify-sender'));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sender verified');
    await page.getByRole('link', { name: 'Back to Settings' }).click();

    const verified = page
      .getByRole('region', { name: 'Email forwarding' })
      .getByRole('list', { name: 'Verified senders' })
      .getByRole('listitem')
      .filter({ hasText: sender });
    await expect(verified).toContainText('Verified');
    await verified.getByRole('button', { name: `Remove ${sender}` }).click();
    await expect(verified).toHaveCount(0);
    await expectNoAccessibilityViolations(page);
  });

  test('a sender link opened while signed out asks for sign-in and then confirms the sender', async ({
    page,
  }) => {
    const email = await signUpAndEnterApp(page);
    await openAppLink(page, 'Settings');
    const sender = `${randomUUID()}@example.test`;
    const card = page.getByRole('region', { name: 'Email forwarding' });
    await card.getByLabel('Add a sender').fill(sender);
    await card.getByRole('button', { name: 'Add sender' }).click();
    await expect(card.getByRole('status').filter({ hasText: `to ${sender}` })).toBeVisible();
    const link = await linkIn(sender, VERIFICATION_SUBJECT, '/verify-sender');

    // The link is opened in a browser that is not signed in.
    await page.context().clearCookies();
    await page.goto(link);
    await expect(page).toHaveURL(/\/sign-in\?next=/);
    await page.getByLabel('Email address').fill(email);
    await page.getByLabel('Password', { exact: true }).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Sender verified');
  });
});
