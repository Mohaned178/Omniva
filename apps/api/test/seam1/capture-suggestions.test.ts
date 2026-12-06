import { setTimeout as sleep } from 'node:timers/promises';
import type { Capture } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PNG_BYTES, uploadedFile } from './support/files.js';
import { arrives, inboxOf, newForwarder, type Forwarder } from './support/forwarding.js';
import { OmnivaHarness } from './support/omniva-harness.js';

const SUGGESTION_TIMEOUT_MS = 20_000;
const POLL_MS = 100;

/**
 * Suggestions about what a Capture is (spec F75, F76; ADR 0005): worked out by rule in the
 * worker, confirmed or dismissed by the user, never acted on unasked.
 */
describe('suggestions about Captures', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function subscriptionTo(user: Forwarder, provider: string) {
    const { data } = await user.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { typeKey: 'subscription', title: `${provider} plan`, fields: { provider } },
    });
    if (!data) throw new Error('The subscription was not made');
    return data;
  }

  async function typed(user: Forwarder, text: string, fileIds: string[] = []): Promise<Capture> {
    const { data } = await user.visitor.api.POST('/v1/workspaces/{workspaceId}/captures', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { text, ...(fileIds.length > 0 && { fileIds }) },
    });
    if (!data) throw new Error('The capture was not made');
    return data;
  }

  /** Waits for the worker to suggest something about the Capture, and returns it as it then stands. */
  async function suggestedAbout(user: Forwarder, captureId: string): Promise<Capture> {
    const deadline = Date.now() + SUGGESTION_TIMEOUT_MS;
    for (;;) {
      const capture = (await inboxOf(user)).find(({ id }) => id === captureId);
      if (capture && capture.suggestions.length > 0) return capture;
      if (Date.now() > deadline) throw new Error('Nothing was suggested in time');
      await sleep(POLL_MS);
    }
  }

  /** Returns once the worker has dealt with a Capture queued after the ones already there. */
  async function afterWorkerHasCaughtUp(user: Forwarder): Promise<void> {
    await subscriptionTo(user, 'Sentinel');
    await arrives(omniva, user, {
      from: user.email,
      subject: 'Fwd: Sentinel',
      body: 'From: hello@sentinel.test',
    });
    const sentinel = (await inboxOf(user)).find(({ email }) => email?.subject === 'Fwd: Sentinel');
    await suggestedAbout(user, sentinel?.id ?? '');
  }

  async function confirm(user: Forwarder, capture: Capture, suggestionId: string) {
    return user.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/captures/{captureId}/suggestions/{suggestionId}/confirm',
      { params: { path: { workspaceId: user.workspaceId, captureId: capture.id, suggestionId } } },
    );
  }

  describe('an email from a known sender', () => {
    it('is suggested to belong with the subscription of that company, until the user confirms', async () => {
      const user = await newForwarder(omniva);
      const netflix = await subscriptionTo(user, 'Netflix');
      await subscriptionTo(user, 'Spotify');

      await arrives(omniva, user, {
        from: user.email,
        subject: 'Fwd: Your receipt',
        body: 'From: Netflix <billing@mail.netflix.com>\nYour plan renews on the 5th.',
      });
      const [waiting] = await inboxOf(user);
      const suggested = await suggestedAbout(user, waiting?.id ?? '');

      expect(suggested.suggestions).toEqual([
        expect.objectContaining({
          kind: 'matches_record',
          record: { id: netflix.id, title: netflix.title, typeKey: 'subscription' },
          otherCaptureId: null,
        }),
      ]);
      expect(suggested.suggestions[0]?.reason).toContain('netflix.com');
      expect(suggested.hintRecord).toBeNull();
    });

    it('is given that subscription as the record it likely belongs with once confirmed', async () => {
      const user = await newForwarder(omniva);
      const netflix = await subscriptionTo(user, 'Netflix');
      await arrives(omniva, user, {
        from: user.email,
        subject: 'Fwd: Your receipt',
        body: 'From: billing@netflix.com',
      });
      const [waiting] = await inboxOf(user);
      const suggested = await suggestedAbout(user, waiting?.id ?? '');

      const response = await confirm(user, suggested, suggested.suggestions[0]?.id ?? '');

      expect(response.response.status).toBe(200);
      expect(response.data?.hintRecord).toEqual(expect.objectContaining({ id: netflix.id }));
      expect(response.data?.suggestions).toEqual([]);
    });

    it('is not suggested to belong with a subscription of another company', async () => {
      const user = await newForwarder(omniva);
      await subscriptionTo(user, 'Spotify');

      await arrives(omniva, user, {
        from: user.email,
        subject: 'Fwd: Offer',
        body: 'From: deals@somewhere-else.test',
      });
      const [stranger] = await inboxOf(user);
      await afterWorkerHasCaughtUp(user);

      expect((await inboxOf(user)).find(({ id }) => id === stranger?.id)?.suggestions).toEqual([]);
    });

    it('is not matched to a subscription of another workspace', async () => {
      const someoneElse = await newForwarder(omniva);
      await subscriptionTo(someoneElse, 'Netflix');
      const user = await newForwarder(omniva);

      await arrives(omniva, user, {
        from: user.email,
        subject: 'Fwd: Your receipt',
        body: 'From: billing@netflix.com',
      });
      const [theirs] = await inboxOf(user);
      await afterWorkerHasCaughtUp(user);

      expect((await inboxOf(user)).find(({ id }) => id === theirs?.id)?.suggestions).toEqual([]);
    });
  });

  describe('a possible duplicate', () => {
    it('is flagged when the same words are captured twice, and nothing is merged unasked', async () => {
      const user = await newForwarder(omniva);
      const first = await typed(user, 'Netflix renews on the 5th at 12.99 a month');
      const second = await typed(user, 'netflix renews on the 5th at 12.99 a month');

      const flagged = await suggestedAbout(user, second.id);

      expect(flagged.suggestions).toEqual([
        expect.objectContaining({ kind: 'possible_duplicate', otherCaptureId: first.id }),
      ]);
      expect((await inboxOf(user)).map(({ id }) => id).sort()).toEqual(
        [first.id, second.id].sort(),
      );
    });

    it('is merged into the other Capture, with its files, once confirmed', async () => {
      const user = await newForwarder(omniva);
      const first = await typed(user, 'Gym membership 30 a month, renews yearly');
      const file = await uploadedFile(user.visitor, user.workspaceId, {
        name: 'receipt.png',
        mediaType: 'image/png',
        bytes: PNG_BYTES,
      });
      const second = await typed(user, 'Gym membership 30 a month, renews yearly', [file.id]);
      const flagged = await suggestedAbout(user, second.id);

      const merged = await confirm(user, flagged, flagged.suggestions[0]?.id ?? '');

      expect(merged.data?.id).toBe(first.id);
      expect(merged.data?.files.map(({ id }) => id)).toEqual([file.id]);
      expect((await inboxOf(user)).map(({ id }) => id)).toEqual([first.id]);
    });

    it('is set aside when dismissed, and both Captures stay', async () => {
      const user = await newForwarder(omniva);
      await typed(user, 'Dentist appointment moved to Thursday');
      const second = await typed(user, 'Dentist appointment moved to Thursday');
      const flagged = await suggestedAbout(user, second.id);

      const { data } = await user.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/captures/{captureId}/suggestions/{suggestionId}/dismiss',
        {
          params: {
            path: {
              workspaceId: user.workspaceId,
              captureId: second.id,
              suggestionId: flagged.suggestions[0]?.id ?? '',
            },
          },
        },
      );

      expect(data?.suggestions).toEqual([]);
      expect(await inboxOf(user)).toHaveLength(2);
    });
  });

  it('stops flagging a duplicate once the Capture it duplicates has been sorted', async () => {
    const user = await newForwarder(omniva);
    const first = await typed(user, 'Passport renewal form filled in on Monday');
    const second = await typed(user, 'Passport renewal form filled in on Monday');
    await suggestedAbout(user, second.id);

    await user.visitor.api.POST('/v1/workspaces/{workspaceId}/captures/{captureId}/sort', {
      params: { path: { workspaceId: user.workspaceId, captureId: first.id } },
      body: { typeKey: 'subscription', title: 'Passport', fields: {} },
    });

    const [remaining, ...others] = await inboxOf(user);
    expect(others).toEqual([]);
    expect(remaining?.id).toBe(second.id);
    expect(remaining?.suggestions).toEqual([]);
  });

  it('refuses to confirm a suggestion that is not there', async () => {
    const user = await newForwarder(omniva);
    const capture = await typed(user, 'Something with no suggestion at all');

    const response = await confirm(user, capture, '00000000-0000-4000-8000-000000000000');

    expect(response.response.status).toBe(404);
  });
});
