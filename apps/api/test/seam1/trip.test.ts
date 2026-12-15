import { setTimeout as sleep } from 'node:timers/promises';
import type { Capture } from '@omniva/schemas';
import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PDF_BYTES, scannedFile, uploadedFile } from './support/files.js';
import {
  arrives,
  HARNESS_START,
  inboxOf,
  newForwarder,
  type Forwarder,
} from './support/forwarding.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf } from './support/users.js';

const SUGGESTION_TIMEOUT_MS = 20_000;
const POLL_MS = 100;
const TRIP_DATES = { startsOn: '2027-03-10', endsOn: '2027-03-17' };
const BOOKING_TEXT = 'Your flight booking confirmation. Departure Lisbon 10 March 07:45.';

/** Travel (light): a trip from a booking, its checks, its cost and its pack (spec H7, stories 117–123). */
describe('a trip', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newRecord(
    user: Forwarder,
    typeKey: string,
    title: string,
    fields: Record<string, string | number> = {},
  ): Promise<string> {
    const { data, error } = await user.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { typeKey, title, fields },
    });
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data.id;
  }

  async function link(
    user: Forwarder,
    fromId: string,
    relationship: 'involves' | 'covers' | 'part_of' | 'costs',
    toId: string,
  ): Promise<void> {
    const { error } = await user.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/records/{recordId}/links',
      {
        params: { path: { workspaceId: user.workspaceId, recordId: fromId } },
        body: { toRecordId: toId, relationship },
      },
    );
    if (error) throw new Error(`The link was not made: ${JSON.stringify(error)}`);
  }

  async function tripChecksOf(user: Forwarder, recordId: string) {
    return user.visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/trip-checks', {
      params: { path: { workspaceId: user.workspaceId, recordId } },
    });
  }

  async function checksOf(user: Forwarder, recordId: string) {
    const { data, response } = await tripChecksOf(user, recordId);
    if (!data) throw new Error(`The trip checks were refused: ${String(response.status)}`);
    return data;
  }

  /** A trip that Ana is travelling on. */
  async function tripWithAna(
    user: Forwarder,
    fields: Record<string, string | number> = TRIP_DATES,
  ) {
    const trip = await newRecord(user, 'trip', 'Lisbon', { destination: 'Portugal', ...fields });
    const ana = await newRecord(user, 'person', 'Ana');
    await link(user, trip, 'involves', ana);
    return { trip, ana };
  }

  async function passportOf(user: Forwarder, holder: string, expiresOn: string) {
    const passport = await newRecord(user, 'passport', 'Ana passport', {
      expiresOn,
      documentNumber: 'X1234567',
    });
    await link(user, passport, 'involves', holder);
    return passport;
  }

  async function typed(user: Forwarder, text: string, fileIds: string[] = []): Promise<Capture> {
    const { data } = await user.visitor.api.POST('/v1/workspaces/{workspaceId}/captures', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { text, ...(fileIds.length > 0 && { fileIds }) },
    });
    if (!data) throw new Error('The capture was not made');
    return data;
  }

  async function suggestedAbout(user: Forwarder, captureId: string): Promise<Capture> {
    const deadline = Date.now() + SUGGESTION_TIMEOUT_MS;
    for (;;) {
      const capture = (await inboxOf(user)).find(({ id }) => id === captureId);
      if (capture && capture.suggestions.length > 0) return capture;
      if (Date.now() > deadline) throw new Error('Nothing was suggested in time');
      await sleep(POLL_MS);
    }
  }

  async function recordsOfType(user: Forwarder, typeKey: string): Promise<readonly string[]> {
    const { data } = await user.visitor.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: user.workspaceId } },
    });
    return data?.records.filter((record) => record.typeKey === typeKey).map(({ id }) => id) ?? [];
  }

  describe('started from a booking confirmation', () => {
    it('is suggested for a forwarded booking, and no trip is made until the user confirms', async () => {
      const user = await newForwarder(omniva);
      await arrives(omniva, user, {
        from: user.email,
        subject: 'Fwd: Your flight booking confirmation',
        body: 'Departure Lisbon 10 March 07:45',
      });
      const [waiting] = await inboxOf(user);

      const suggested = await suggestedAbout(user, waiting?.id ?? '');

      expect(suggested.suggestions).toEqual([
        expect.objectContaining({ kind: 'create_trip', record: null, otherCaptureId: null }),
      ]);
      expect(await recordsOfType(user, 'trip')).toEqual([]);
    });

    it('is not suggested for a receipt, even one that says confirmation', async () => {
      const user = await newForwarder(omniva);
      await arrives(omniva, user, {
        from: user.email,
        subject: 'Fwd: Your Netflix receipt',
        body: 'Thanks for your payment. Confirmation 12345',
      });
      const [receipt] = await inboxOf(user);
      // A booking queued after it is dealt with only once the receipt has been.
      const sentinel = await typed(user, BOOKING_TEXT);
      await suggestedAbout(user, sentinel.id);

      expect((await inboxOf(user)).find(({ id }) => id === receipt?.id)?.suggestions).toEqual([]);
    });

    it('makes one trip once confirmed, which the booking then likely belongs with', async () => {
      const user = await newForwarder(omniva);
      const capture = await typed(user, BOOKING_TEXT);
      const suggested = await suggestedAbout(user, capture.id);

      const confirmed = await user.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/captures/{captureId}/suggestions/{suggestionId}/confirm',
        {
          params: {
            path: {
              workspaceId: user.workspaceId,
              captureId: capture.id,
              suggestionId: suggested.suggestions[0]?.id ?? '',
            },
          },
        },
      );

      expect(confirmed.response.status).toBe(200);
      expect(confirmed.data?.hintRecord).toEqual(expect.objectContaining({ typeKey: 'trip' }));
      expect(confirmed.data?.suggestions).toEqual([]);
      expect(await recordsOfType(user, 'trip')).toEqual([confirmed.data?.hintRecord?.id]);
    });

    it('becomes a trip whose booking and documents are part of it, and download together', async () => {
      const user = await newForwarder(omniva);
      const upload = await uploadedFile(user.visitor, user.workspaceId, {
        name: 'ticket.pdf',
        mediaType: 'application/pdf',
        bytes: PDF_BYTES,
      });
      const capture = await typed(user, BOOKING_TEXT, [upload.id]);
      const suggested = await suggestedAbout(user, capture.id);
      const confirmed = await user.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/captures/{captureId}/suggestions/{suggestionId}/confirm',
        {
          params: {
            path: {
              workspaceId: user.workspaceId,
              captureId: capture.id,
              suggestionId: suggested.suggestions[0]?.id ?? '',
            },
          },
        },
      );
      const tripId = confirmed.data?.hintRecord?.id ?? '';

      const sorted = await user.visitor.api.POST(
        '/v1/workspaces/{workspaceId}/captures/{captureId}/sort',
        {
          params: { path: { workspaceId: user.workspaceId, captureId: capture.id } },
          body: {
            typeKey: 'booking',
            title: 'Flight to Lisbon',
            fields: { provider: 'TAP', startsAt: '2027-03-10T07:45+00:00[Europe/Lisbon]' },
          },
        },
      );
      await scannedFile(user.visitor, user.workspaceId, upload.id);
      const { data: links } = await user.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/links',
        { params: { path: { workspaceId: user.workspaceId, recordId: sorted.data?.id ?? '' } } },
      );
      const pack = await user.visitor.raw(
        'GET',
        '/v1/workspaces/{workspaceId}/records/{recordId}/files.zip',
        {
          params: { workspaceId: user.workspaceId, recordId: tripId },
        },
      );

      expect(
        links?.links.map(({ relationship, direction, record }) => [
          relationship,
          direction,
          record.id,
        ]),
      ).toEqual([['part_of', 'outgoing', tripId]]);
      expect(Object.keys(unzipSync(new Uint8Array(await pack.arrayBuffer())))).toEqual([
        'ticket.pdf',
      ]);
    });
  });

  describe('where it is by date', () => {
    it('moves from upcoming to in progress to past as the days go by', async () => {
      const user = await newForwarder(omniva);
      const { trip } = await tripWithAna(user);

      const before = (await checksOf(user, trip)).status;
      omniva.clock.setTo(new Date('2027-03-17T12:00:00Z'));
      const onLastDay = (await checksOf(user, trip)).status;
      omniva.clock.setTo(new Date('2027-03-18T12:00:00Z'));
      const after = (await checksOf(user, trip)).status;
      omniva.clock.setTo(HARNESS_START);

      expect([before, onLastDay, after]).toEqual(['upcoming', 'in_progress', 'past']);
    });

    it('has no status until it has dates', async () => {
      const user = await newForwarder(omniva);
      const trip = await newRecord(user, 'trip', 'Someday');

      expect((await checksOf(user, trip)).status).toBe('undated');
    });
  });

  describe('its checks', () => {
    it("says a traveller's passport is valid through the trip plus the default six months", async () => {
      const user = await newForwarder(omniva);
      const { trip, ana } = await tripWithAna(user);
      const passport = await passportOf(user, ana, '2027-09-17');

      const checks = await checksOf(user, trip);

      expect(checks.marginMonths).toBe(6);
      expect(checks.travellers).toEqual([
        expect.objectContaining({
          person: { id: ana, title: 'Ana' },
          identityDocument: {
            outcome: 'valid',
            requiredThrough: '2027-09-17',
            document: { id: passport, title: 'Ana passport' },
          },
        }),
      ]);
    });

    it('names the day documents must last to even when nobody travels yet, and not before the trip has an end', async () => {
      const user = await newForwarder(omniva);
      const { trip } = await tripWithAna(user);
      const alone = await newRecord(user, 'trip', 'Porto', { startsOn: '2027-05-01' });
      expect((await checksOf(user, trip)).documentsValidUntil).toBe('2027-09-17');
      expect((await checksOf(user, alone)).documentsValidUntil).toBeNull();

      await user.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: user.workspaceId, recordId: trip } },
        body: { fields: { ...TRIP_DATES, validityMarginMonths: 3 } },
      });

      expect((await checksOf(user, trip)).documentsValidUntil).toBe('2027-06-17');
    });

    it('warns when the passport runs out before the margin does, and follows the margin the trip sets', async () => {
      const user = await newForwarder(omniva);
      const { trip, ana } = await tripWithAna(user);
      await passportOf(user, ana, '2027-08-31');
      expect((await checksOf(user, trip)).travellers[0]?.identityDocument.outcome).toBe(
        'expires_too_soon',
      );

      await user.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: user.workspaceId, recordId: trip } },
        body: { fields: { ...TRIP_DATES, validityMarginMonths: 3 } },
      });
      const checks = await checksOf(user, trip);

      expect(checks.marginMonths).toBe(3);
      expect(checks.travellers[0]?.identityDocument).toEqual(
        expect.objectContaining({ outcome: 'valid', requiredThrough: '2027-06-17' }),
      );
    });

    it('says there is no document for a traveller who has none, and never shows document numbers', async () => {
      const user = await newForwarder(omniva);
      const { trip, ana } = await tripWithAna(user);
      expect((await checksOf(user, trip)).travellers[0]?.identityDocument.outcome).toBe(
        'no_document',
      );

      await passportOf(user, ana, '2030-01-01');

      expect(JSON.stringify(await checksOf(user, trip))).not.toContain('X1234567');
    });

    it('finds a policy that covers the traveller for the trip dates, and says when there is none', async () => {
      const user = await newForwarder(omniva);
      const { trip, ana } = await tripWithAna(user);
      expect((await checksOf(user, trip)).travellers[0]?.insurance).toEqual({
        outcome: 'none_found',
        policy: null,
      });

      const policy = await newRecord(user, 'insurance_policy', 'Travel cover', {
        startedOn: '2027-01-01',
        renewsOn: '2028-01-01',
      });
      await link(user, policy, 'covers', ana);

      expect((await checksOf(user, trip)).travellers[0]?.insurance).toEqual({
        outcome: 'covered',
        policy: { id: policy, title: 'Travel cover' },
      });
    });

    it('does not count a policy that covers someone else, or one that has been archived', async () => {
      const user = await newForwarder(omniva);
      const { trip, ana } = await tripWithAna(user);
      const ben = await newRecord(user, 'person', 'Ben');
      const forBen = await newRecord(user, 'insurance_policy', 'Ben cover', {
        startedOn: '2027-01-01',
        renewsOn: '2028-01-01',
      });
      await link(user, forBen, 'covers', ben);
      const old = await newRecord(user, 'insurance_policy', 'Old cover', {
        startedOn: '2027-01-01',
        renewsOn: '2028-01-01',
      });
      await link(user, old, 'covers', ana);
      await user.visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
        params: { path: { workspaceId: user.workspaceId, recordId: old } },
      });

      expect((await checksOf(user, trip)).travellers[0]?.insurance.outcome).toBe('none_found');
    });

    it('is only for a trip', async () => {
      const user = await newForwarder(omniva);
      const car = await newRecord(user, 'vehicle', 'Car');

      expect((await tripChecksOf(user, car)).response.status).toBe(409);
    });

    it('cannot be read from another workspace', async () => {
      const owner = await newForwarder(omniva);
      const { trip } = await tripWithAna(owner);
      const stranger = await newForwarder(omniva);
      const session = await currentSessionOf(stranger.visitor);

      const { response } = await stranger.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/trip-checks',
        { params: { path: { workspaceId: session.personalWorkspace.id, recordId: trip } } },
      );

      expect(response.status).toBe(404);
    });
  });

  describe('its cost', () => {
    async function costOf(user: Forwarder, recordId: string) {
      const { data } = await user.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
        { params: { path: { workspaceId: user.workspaceId, recordId } } },
      );
      if (!data) throw new Error('The cost was refused');
      return data;
    }

    async function inEuros(user: Forwarder): Promise<void> {
      await user.visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId: user.workspaceId } },
        body: { timeZone: 'UTC', quietHours: null, mainCurrency: 'EUR' },
      });
    }

    it('adds the costs of the trip, and says what it includes', async () => {
      const user = await newForwarder(omniva);
      const { trip } = await tripWithAna(user);
      await user.visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId: user.workspaceId } },
        body: { timeZone: 'UTC', quietHours: null, mainCurrency: 'EUR' },
      });
      const flights = await newRecord(user, 'cost', 'Flights', { amount: 320_00, currency: 'EUR' });
      const hotel = await newRecord(user, 'cost', 'Hotel', { amount: 410_50, currency: 'EUR' });
      await link(user, flights, 'costs', trip);
      await link(user, hotel, 'costs', trip);

      const { data } = await user.visitor.api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/cost-of-ownership',
        { params: { path: { workspaceId: user.workspaceId, recordId: trip } } },
      );

      expect(data?.recorded.converted).toEqual({ minorUnits: 730_50, currency: 'EUR' });
      expect(data?.included.map(({ title }) => title).sort()).toEqual(['Flights', 'Hotel']);
    });

    it('says what each cost adds, so the biggest can be shown', async () => {
      const user = await newForwarder(omniva);
      const { trip } = await tripWithAna(user);
      await inEuros(user);
      const flights = await newRecord(user, 'cost', 'Flights', { amount: 320_00, currency: 'EUR' });
      const hotel = await newRecord(user, 'cost', 'Hotel', { amount: 690_00, currency: 'EUR' });
      await link(user, flights, 'costs', trip);
      await link(user, hotel, 'costs', trip);

      const cost = await costOf(user, trip);

      expect(cost.included.map(({ title, total }) => [title, total.converted])).toEqual([
        ['Flights', { minorUnits: 320_00, currency: 'EUR' }],
        ['Hotel', { minorUnits: 690_00, currency: 'EUR' }],
      ]);
    });

    it('also counts a cost that is part of the trip, as a cost sorted into a trip is, once', async () => {
      const user = await newForwarder(omniva);
      const { trip } = await tripWithAna(user);
      await inEuros(user);
      const taxi = await newRecord(user, 'cost', 'Taxi', { amount: 30_00, currency: 'EUR' });
      const hotel = await newRecord(user, 'cost', 'Hotel', { amount: 410_50, currency: 'EUR' });
      await link(user, taxi, 'part_of', trip);
      await link(user, hotel, 'part_of', trip);
      await link(user, hotel, 'costs', trip);

      const cost = await costOf(user, trip);

      expect(cost.recorded.converted).toEqual({ minorUnits: 440_50, currency: 'EUR' });
      expect(cost.included.map(({ title }) => title).sort()).toEqual(['Hotel', 'Taxi']);
    });

    it('does not count a cost that is part of anything but a plan, so other records add up as before', async () => {
      const user = await newForwarder(omniva);
      await inEuros(user);
      const car = await newRecord(user, 'vehicle', 'Corolla');
      const fuel = await newRecord(user, 'cost', 'Fuel', { amount: 60_00, currency: 'EUR' });
      await link(user, fuel, 'part_of', car);

      const cost = await costOf(user, car);

      expect(cost.included).toEqual([]);
      expect(cost.recorded.converted).toEqual({ minorUnits: 0, currency: 'EUR' });
    });
  });
});
