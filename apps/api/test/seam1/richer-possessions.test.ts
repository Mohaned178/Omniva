import type { TypeDefinition } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { csvBytes, importedSpreadsheet, previewedImport } from './support/spreadsheets.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00.000Z');
/** The worker's email goes out in wall-clock time, so a test waits for it. */
const DELIVERY_TIMEOUT_MS = 15_000;
const PRICE_PAID = { amountField: 'purchasePrice', currencyField: 'currency' } as const;

/** What a possession records beyond its make: a price, a warranty, a service or a valuation (stories 93, 94, 111). */
describe('richer possessions', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let email: string;
  let workspaceId: string;
  let types: readonly TypeDefinition[];

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    omniva.clock.setTo(TODAY);
    me = await signedInUser(omniva);
    const session = await currentSessionOf(me);
    workspaceId = session.personalWorkspace.id;
    email = session.user.email;
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId } },
    });
    types = data?.types ?? [];
  });
  afterAll(async () => {
    await omniva.stop();
  });

  const typeOf = (key: string): TypeDefinition => {
    const found = types.find((type) => type.key === key);
    if (!found) throw new Error(`No Type ${key}`);
    return found;
  };
  const keysOf = (key: string) => typeOf(key).fields.map((field) => field.key);

  function create(
    typeKey: string,
    title: string,
    fields: Record<string, string | number> = {},
    acknowledgeImplausibleDates?: boolean,
  ) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey,
        title,
        fields,
        ...(acknowledgeImplausibleDates !== undefined && { acknowledgeImplausibleDates }),
      },
    });
  }

  async function created(typeKey: string, title: string, fields: Record<string, string | number>) {
    const { data, error } = await create(typeKey, title, fields);
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    return data;
  }

  async function warrantyOf(recordId: string) {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/warranty', {
      params: { path: { workspaceId, recordId } },
    });
    return data;
  }

  describe('the price paid', () => {
    it.each(['electronics', 'appliance', 'furniture'])(
      'is a money field with its currency on %s, as it is on a vehicle',
      (typeKey) => {
        expect(typeOf(typeKey).fields).toEqual(
          expect.arrayContaining([
            { key: 'purchasePrice', kind: 'number' },
            { key: 'currency', kind: 'text' },
          ]),
        );
        expect(typeOf(typeKey).moneyFields).toEqual([PRICE_PAID]);
      },
    );

    it('is on a vehicle, and a valuable has its estimated value but no purchase price', () => {
      expect(typeOf('vehicle').moneyFields).toEqual([PRICE_PAID]);
      expect(keysOf('valuable')).not.toContain('purchasePrice');
      expect(typeOf('valuable').moneyFields).toEqual([
        { amountField: 'estimatedValue', currencyField: 'currency' },
      ]);
    });

    it.each(['electronics', 'appliance', 'furniture'])(
      'is kept as minor units of its currency on %s',
      async (typeKey) => {
        const record = await created(typeKey, 'Bought new', {
          purchasePrice: 129_900,
          currency: 'EUR',
        });

        expect(record.fields).toEqual({ purchasePrice: 129_900, currency: 'EUR' });
        const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
          params: { path: { workspaceId, recordId: record.id } },
        });
        expect(data?.fields).toEqual({ purchasePrice: 129_900, currency: 'EUR' });
      },
    );

    it('leaves an old record, with no price, as it was', async () => {
      const record = await created('electronics', 'Old radio', { brand: 'Roberts' });

      expect(record.fields).toEqual({ brand: 'Roberts' });
    });
  });

  describe('a furniture warranty', () => {
    it('is a Key date with the same 30-day reminder as electronics', () => {
      expect(typeOf('furniture').fields).toContainEqual({ key: 'warrantyExpiresOn', kind: 'date' });
      expect(typeOf('furniture').keyDateFields).toEqual(['warrantyExpiresOn']);
      expect(typeOf('furniture').defaultReminderRules).toEqual([
        { keyDateField: 'warrantyExpiresOn', daysBefore: 30 },
      ]);
    });

    it('answers the Warranty card: under warranty until the day it ends, then past it', async () => {
      const sofa = await created('furniture', 'Sofa', { warrantyExpiresOn: '2027-06-30' });
      const table = await created('furniture', 'Table', { warrantyExpiresOn: '2027-02-28' });

      expect(await warrantyOf(sofa.id)).toEqual({
        status: 'under_warranty',
        endsOn: '2027-06-30',
      });
      expect(await warrantyOf(table.id)).toEqual({
        status: 'past_warranty',
        endsOn: '2027-02-28',
      });
    });

    it('starts with its reminder, and emails it when the warranty end comes near', async () => {
      const sofa = await created('furniture', 'Wardrobe', { warrantyExpiresOn: '2027-03-06' });
      await omniva.recordChangesPassedOn();

      expect(sofa.reminderRules).toEqual([{ keyDateField: 'warrantyExpiresOn', daysBefore: 30 }]);
      await expect
        .poll(
          async () =>
            (await omniva.mail.messagesTo(email)).filter(
              ({ subject }) => subject === 'Reminder: Wardrobe',
            ),
          { timeout: DELIVERY_TIMEOUT_MS },
        )
        .toHaveLength(1);
    });

    it('keeps saying nothing is recorded for a piece with no warranty date', async () => {
      const chair = await created('furniture', 'Chair', {});

      expect(await warrantyOf(chair.id)).toEqual({ status: 'not_recorded' });
    });
  });

  describe('an appliance’s next service', () => {
    it('is one optional Key date, suggested 30 days before as on a vehicle', () => {
      expect(typeOf('appliance').fields).toContainEqual({ key: 'serviceDueOn', kind: 'date' });
      expect(typeOf('appliance').keyDateFields).toEqual(['warrantyExpiresOn', 'serviceDueOn']);
      expect(typeOf('appliance').defaultReminderRules).toEqual([
        { keyDateField: 'warrantyExpiresOn', daysBefore: 30 },
        { keyDateField: 'serviceDueOn', daysBefore: 30 },
      ]);
    });

    it('is on the appliance and no other of the three, which do not share a definition', () => {
      expect(keysOf('electronics')).not.toContain('serviceDueOn');
      expect(keysOf('furniture')).not.toContain('serviceDueOn');
      expect(typeOf('electronics').defaultReminderRules).toEqual([
        { keyDateField: 'warrantyExpiresOn', daysBefore: 30 },
      ]);
    });

    it('is kept as given and starts with the rule', async () => {
      const boiler = await created('appliance', 'Boiler', { serviceDueOn: '2027-09-15' });

      expect(boiler.fields).toEqual({ serviceDueOn: '2027-09-15' });
      expect(boiler.reminderRules).toEqual([
        { keyDateField: 'warrantyExpiresOn', daysBefore: 30 },
        { keyDateField: 'serviceDueOn', daysBefore: 30 },
      ]);
    });

    it('is shown among the dates coming up', async () => {
      await created('appliance', 'Oven', { serviceDueOn: '2027-03-11' });

      const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
        params: { path: { workspaceId } },
      });
      expect(data?.upcoming.filter(({ fieldKey }) => fieldKey === 'serviceDueOn')).toContainEqual(
        expect.objectContaining({ typeKey: 'appliance', date: '2027-03-11' }),
      );
    });
  });

  describe('a valuable’s next valuation', () => {
    it('is one optional Key date, suggested 30 days before', () => {
      expect(typeOf('valuable').fields).toContainEqual({ key: 'valuationDueOn', kind: 'date' });
      expect(typeOf('valuable').keyDateFields).toEqual(['valuationDueOn']);
      expect(typeOf('valuable').defaultReminderRules).toEqual([
        { keyDateField: 'valuationDueOn', daysBefore: 30 },
      ]);
    });

    it('is kept as given, a month alone included, and starts with the rule', async () => {
      const ring = await created('valuable', 'Ring', { valuationDueOn: '2027-11' });

      expect(ring.fields).toEqual({ valuationDueOn: '2027-11' });
      expect(ring.reminderRules).toEqual([{ keyDateField: 'valuationDueOn', daysBefore: 30 }]);
    });
  });

  describe('date order', () => {
    it.each([
      ['a warranty on electronics ending before it was bought', 'electronics', 'warrantyExpiresOn'],
      ['a warranty on an appliance ending before it was bought', 'appliance', 'warrantyExpiresOn'],
      ['a warranty on furniture ending before it was bought', 'furniture', 'warrantyExpiresOn'],
      ['a service on an appliance due before it was bought', 'appliance', 'serviceDueOn'],
    ])('stops %s before saving', async (_case, typeKey, later) => {
      const attempt = await create(typeKey, 'Backwards', {
        purchasedOn: '2026-06-01',
        [later]: '2025-06-01',
      });

      expect(attempt.response.status).toBe(409);
      expect(attempt.error?.code).toBe('IMPLAUSIBLE_DATES');
    });

    it('lets a warranty and a service that follow the purchase through', async () => {
      const attempt = await create('appliance', 'In order', {
        purchasedOn: '2026-06-01',
        warrantyExpiresOn: '2028-06-01',
        serviceDueOn: '2027-06-01',
      });

      expect(attempt.response.status).toBe(201);
    });

    it('stops an edit that moves the service before the purchase', async () => {
      const dishwasher = await created('appliance', 'Dishwasher', { purchasedOn: '2026-06-01' });

      const edit = await me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: dishwasher.id } },
        body: { fields: { purchasedOn: '2026-06-01', serviceDueOn: '2025-01-01' } },
      });

      expect(edit.response.status).toBe(409);
    });

    it('is only on the Types that have the two dates', () => {
      expect(typeOf('appliance').dateOrder).toEqual([
        { earlier: 'purchasedOn', later: 'warrantyExpiresOn' },
        { earlier: 'purchasedOn', later: 'serviceDueOn' },
      ]);
      expect(typeOf('furniture').dateOrder).toEqual([
        { earlier: 'purchasedOn', later: 'warrantyExpiresOn' },
      ]);
    });
  });

  describe('importing the new fields', () => {
    const HEADINGS = ['Name', 'Price paid', 'Currency', 'Bought on', 'Next service due'];

    it('matches the headings by the labels the app shows', async () => {
      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'appliance',
        format: 'csv',
        bytes: csvBytes([HEADINGS, ['Washer', '499.90', 'EUR', '2026-05-01', '2027-05-01']]),
      });

      expect(
        preview.columns.map(({ heading, suggestedTarget }) => [heading, suggestedTarget]),
      ).toEqual([
        ['Name', 'title'],
        ['Price paid', 'purchasePrice'],
        ['Currency', 'currency'],
        ['Bought on', 'purchasedOn'],
        ['Next service due', 'serviceDueOn'],
      ]);
    });

    it('reads the price as written, into minor units, and the dates', async () => {
      const batch = await importedSpreadsheet(me, workspaceId, {
        typeKey: 'appliance',
        format: 'csv',
        bytes: csvBytes([HEADINGS, ['Washer', '499.90', 'EUR', '2026-05-01', '2027-05-01']]),
        mapping: {
          title: 0,
          fields: { purchasePrice: 1, currency: 2, purchasedOn: 3, serviceDueOn: 4 },
        },
      });

      const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
      });
      const washer = data?.records.find(({ title }) => title === 'Washer');
      expect(batch.recordCount).toBe(1);
      expect(washer?.fields).toEqual({
        purchasePrice: 49_990,
        currency: 'EUR',
        purchasedOn: '2026-05-01',
        serviceDueOn: '2027-05-01',
      });
    });

    it('matches the valuation heading on a valuable, and the warranty one on furniture', async () => {
      const valuable = await previewedImport(me, workspaceId, {
        typeKey: 'valuable',
        format: 'csv',
        bytes: csvBytes([
          ['Name', 'Next valuation due'],
          ['Ring', '2027-11-01'],
        ]),
      });
      const furniture = await previewedImport(me, workspaceId, {
        typeKey: 'furniture',
        format: 'csv',
        bytes: csvBytes([
          ['Name', 'Warranty ends on'],
          ['Sofa', '2028-01-01'],
        ]),
      });

      expect(valuable.columns.map(({ suggestedTarget }) => suggestedTarget)).toEqual([
        'title',
        'valuationDueOn',
      ]);
      expect(furniture.columns.map(({ suggestedTarget }) => suggestedTarget)).toEqual([
        'title',
        'warrantyExpiresOn',
      ]);
    });
  });
});
