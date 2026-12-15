import type { ImportMapping } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { forgetExchangeRates } from './support/exchange-rate-cache.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { ScriptedExchangeRates } from './support/scripted-exchange-rates.js';
import {
  csvBytes,
  importSpreadsheet,
  importedSpreadsheet,
  previewedImport,
} from './support/spreadsheets.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00Z');
const HEADINGS = ['Name', 'Cost', 'Currency', 'Cycle', 'Renews on'];
const MAPPING: ImportMapping = {
  title: 0,
  fields: { cost: 1, currency: 2, renewsOn: 4 },
  cycle: 3,
};
const NO_CYCLE_MAPPING: ImportMapping = { title: 0, fields: { cost: 1, currency: 2 } };

/** Prices are read as written, and a cycle column makes a subscription count (stories 136, 103). */
describe('Spreadsheet import of prices and cycles', () => {
  const rates = new ScriptedExchangeRates();
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    await forgetExchangeRates();
    omniva = await OmnivaHarness.start({ exchangeRates: rates });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(mainCurrency?: string): Promise<void> {
    omniva.clock.setTo(TODAY);
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
    if (mainCurrency !== undefined) {
      await me.api.PUT('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId } },
        body: { timeZone: 'UTC', quietHours: null, mainCurrency },
      });
    }
  }

  const upload = (
    rows: readonly (readonly (string | number | null)[])[],
    mapping: ImportMapping = MAPPING,
  ) => ({
    typeKey: 'subscription',
    format: 'csv' as const,
    bytes: csvBytes([HEADINGS, ...rows]),
    mapping,
  });

  async function subscriptions() {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
    });
    return (data?.records ?? []).filter(({ typeKey }) => typeKey === 'subscription');
  }

  async function recurring() {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/recurring', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error('All recurring was refused');
    return data;
  }

  async function problemsOf(rows: readonly (readonly (string | number | null)[])[]) {
    const preview = await previewedImport(me, workspaceId, upload(rows));
    return preview.rows.map(({ problems }) => problems);
  }

  describe('prices', () => {
    it('reads 30, 11.99 and 2.99 in euros as €30.00, €11.99 and €2.99', async () => {
      await newMember();

      await importedSpreadsheet(
        me,
        workspaceId,
        upload(
          [
            ['Gym', '30', 'EUR'],
            ['Netflix', '11.99', 'EUR'],
            ['Storage', '2.99', 'EUR'],
          ],
          NO_CYCLE_MAPPING,
        ),
      );

      const imported = await subscriptions();
      expect(
        imported.map(({ title, fields }) => [title, fields.cost, fields.currency]).sort(),
      ).toEqual([
        ['Gym', 3000, 'EUR'],
        ['Netflix', 1199, 'EUR'],
        ['Storage', 299, 'EUR'],
      ]);
    });

    it('reads a price a spreadsheet stored as a number the same way', async () => {
      await newMember();

      await importedSpreadsheet(
        me,
        workspaceId,
        upload([['Netflix', 11.99, 'EUR']], NO_CYCLE_MAPPING),
      );

      expect((await subscriptions()).map(({ fields }) => fields.cost)).toEqual([1199]);
    });

    it('reads a price by the row’s own currency, so a yen has no minor unit', async () => {
      await newMember();

      await importedSpreadsheet(
        me,
        workspaceId,
        upload(
          [
            ['Tokyo gym', '5000', 'JPY'],
            ['Kuwait bank', '1.250', 'KWD'],
          ],
          NO_CYCLE_MAPPING,
        ),
      );

      expect(
        (await subscriptions()).map(({ title, fields }) => [title, fields.cost]).sort(),
      ).toEqual([
        ['Kuwait bank', 1250],
        ['Tokyo gym', 5000],
      ]);
    });

    it('reads a price by the main currency when no column gives one, and records that currency', async () => {
      await newMember('GBP');
      const mapping: ImportMapping = { title: 0, fields: { cost: 1 } };

      await importedSpreadsheet(me, workspaceId, upload([['Netflix', '11.99']], mapping));

      expect((await subscriptions()).map(({ fields }) => [fields.cost, fields.currency])).toEqual([
        [1199, 'GBP'],
      ]);
    });

    it('reads a price by the main currency when the row’s currency cell is blank', async () => {
      await newMember('USD');

      await importedSpreadsheet(
        me,
        workspaceId,
        upload([['Netflix', '11.99', null]], NO_CYCLE_MAPPING),
      );

      expect((await subscriptions()).map(({ fields }) => [fields.cost, fields.currency])).toEqual([
        [1199, 'USD'],
      ]);
    });

    it('says a price with no currency anywhere is missing its currency, and skips the row', async () => {
      await newMember();

      const problems = await problemsOf([['Netflix', '11.99', null, 'monthly', '2027-04-01']]);

      expect(problems).toEqual([[{ target: 'currency', problem: 'missing' }]]);
    });

    it('says more decimals than the currency allows is a row problem, and which', async () => {
      await newMember();

      const problems = await problemsOf([
        ['Too fine', '2.999', 'EUR', 'monthly', '2027-04-01'],
        ['Yen cents', '5.5', 'JPY', 'monthly', '2027-04-01'],
      ]);

      expect(problems).toEqual([
        [{ target: 'cost', problem: 'too_many_decimals' }],
        [{ target: 'cost', problem: 'too_many_decimals' }],
      ]);
    });

    it.each(['free', '1,50', '€5', '1e3'])(
      'says a price written as “%s” is not a number, and never repeats it',
      async (text) => {
        await newMember();

        const preview = await previewedImport(
          me,
          workspaceId,
          upload([['Netflix', text, 'EUR', 'monthly', '2027-04-01']]),
        );

        expect(preview.rows[0]?.problems).toEqual([{ target: 'cost', problem: 'not_a_number' }]);
        expect(JSON.stringify(preview.rows)).not.toContain(text);
      },
    );

    it('says a currency that is not an ISO code is not valid', async () => {
      await newMember();

      const problems = await problemsOf([['Netflix', '11.99', 'ZZZ', 'monthly', '2027-04-01']]);

      expect(problems).toEqual([[{ target: 'currency', problem: 'invalid' }]]);
    });
  });

  describe('the cycle', () => {
    it.each([
      ['week', 'weekly'],
      ['Weekly', 'weekly'],
      ['month', 'monthly'],
      [' MONTHLY ', 'monthly'],
      ['year', 'yearly'],
      ['yearly', 'yearly'],
    ])('reads “%s” as a %s auto-renewing cycle', async (word, frequency) => {
      await newMember('EUR');

      await importedSpreadsheet(
        me,
        workspaceId,
        upload([['Netflix', '11.99', 'EUR', word, '2027-04-01']]),
      );

      const { items } = await recurring();
      expect(items).toMatchObject([
        { title: 'Netflix', cycle: { frequency, interval: 1 }, isCounted: true },
      ]);
    });

    it('says a word that is not a cycle is a row problem, and skips the row', async () => {
      await newMember();

      const problems = await problemsOf([
        ['Gym', '30', 'EUR', 'fortnightly', '2027-04-01'],
        ['Netflix', '11.99', 'EUR', 'monthly', '2027-04-01'],
      ]);

      expect(problems).toEqual([[{ target: '.cycle', problem: 'not_a_cycle' }], []]);
    });

    it('leaves the cycle empty when the cell is blank', async () => {
      await newMember('EUR');

      await importedSpreadsheet(me, workspaceId, upload([['Netflix', '11.99', 'EUR', null, null]]));

      expect((await recurring()).items).toMatchObject([{ cycle: null, isCounted: false }]);
    });

    it('says a cycle needs the day it counts from', async () => {
      await newMember();

      const problems = await problemsOf([
        ['No date', '11.99', 'EUR', 'monthly', null],
        ['Month only', '11.99', 'EUR', 'monthly', '2027-04'],
      ]);

      expect(problems).toEqual([
        [{ target: 'renewsOn', problem: 'missing' }],
        [{ target: 'renewsOn', problem: 'invalid' }],
      ]);
    });

    it('counts imported subscriptions with a price and a cycle in Recurring', async () => {
      await newMember('EUR');

      await importedSpreadsheet(
        me,
        workspaceId,
        upload([
          ['Netflix', '11.99', 'EUR', 'monthly', '2027-04-01'],
          ['Storage', '24', 'EUR', 'yearly', '2027-06-01'],
          ['Gym', '30', 'EUR', null, '2027-05-01'],
        ]),
      );

      const view = await recurring();
      expect(view.items.map(({ title, isCounted }) => [title, isCounted]).sort()).toEqual([
        ['Gym', false],
        ['Netflix', true],
        ['Storage', true],
      ]);
      // 11.99 a month and 24.00 a year.
      expect(view.monthly.converted).toEqual({ minorUnits: 1_399, currency: 'EUR' });
    });

    it('refuses a cycle column for a Type with no cycle', async () => {
      await newMember();

      const response = await importSpreadsheet(me, workspaceId, {
        ...upload([['Skoda', '1', 'EUR', 'monthly']]),
        typeKey: 'vehicle',
        mapping: { title: 0, fields: {}, cycle: 3 },
      });

      expect(response.status).toBe(400);
    });
  });

  describe('matching the cycle column', () => {
    it.each(['Cycle', 'How often it renews', 'Billing', 'Frequency', 'billing cycle'])(
      'suggests a column headed “%s” for the cycle',
      async (heading) => {
        await newMember();

        const preview = await previewedImport(me, workspaceId, {
          typeKey: 'subscription',
          format: 'csv',
          bytes: csvBytes([
            ['Name', 'Cost', heading],
            ['Netflix', '11.99', 'monthly'],
          ]),
        });

        expect(preview.mapping).toEqual({ title: 0, fields: { cost: 1 }, cycle: 2 });
      },
    );

    it('suggests no cycle column for a Type with no cycle', async () => {
      await newMember();

      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes: csvBytes([
          ['Name', 'Cycle'],
          ['Skoda', 'monthly'],
        ]),
      });

      expect(preview.mapping).toEqual({ title: 0, fields: {} });
    });
  });
});
