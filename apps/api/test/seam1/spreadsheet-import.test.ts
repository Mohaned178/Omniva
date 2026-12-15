import { randomUUID } from 'node:crypto';
import type { ApiError, ImportBatch, ImportMapping } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { sharedWorkspaceWith } from './support/shared-workspace.js';
import {
  csvBytes,
  importSpreadsheet,
  importedSpreadsheet,
  previewImport,
  previewedImport,
  xlsxBytes,
} from './support/spreadsheets.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');
const HEADINGS = ['Name', 'Make', 'Year', 'Registration expires on'];
const FLEET = [
  ['Family car', 'Skoda', 2019, '2027-09-30'],
  ['Work van', 'Ford', 2016, '2027-11-15'],
  ['Weekend bike', 'Honda', null, null],
] as const;
/** What the headings above mean, as the preview suggests and the user confirms. */
const FLEET_MAPPING: ImportMapping = {
  title: 0,
  fields: { make: 1, year: 2, registrationExpiresOn: 3 },
};
const ROW_WITH_NO_NAME = [null, 'Fiat', 2020, '2027-10-01'] as const;
const ROW_WITH_UNREADABLE_YEAR = ['Old banger', 'Austin', 'nineteen', '2027-10-02'] as const;
const ROW_WITH_UNREADABLE_DATE = ['Day-first car', 'Seat', 2018, '30/09/2027'] as const;

/** Importing a spreadsheet into a Type: matching, preview, one batch, undo (spec L136, B26). */
describe('Spreadsheet import', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ apiModules: [StandInTypesModule] });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<void> {
    omniva.clock.setTo(HARNESS_START);
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  }

  const fleetCsv = (extraRows: readonly (readonly (string | number | null)[])[] = []) =>
    csvBytes([HEADINGS, ...FLEET, ...extraRows]);
  const fleetUpload = (extraRows: readonly (readonly (string | number | null)[])[] = []) => ({
    typeKey: 'vehicle',
    format: 'csv' as const,
    bytes: fleetCsv(extraRows),
    mapping: FLEET_MAPPING,
  });

  async function vehicles() {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
    });
    return (data?.records ?? []).filter(({ typeKey }) => typeKey === 'vehicle');
  }

  async function timeline() {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/activity', {
      params: { path: { workspaceId } },
    });
    return data?.entries ?? [];
  }

  async function upcomingDates() {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
      params: { path: { workspaceId } },
    });
    return data?.upcoming ?? [];
  }

  async function undo(batch: ImportBatch): Promise<Response> {
    return me.raw('POST', '/v1/workspaces/{workspaceId}/imports/{importBatchId}/undo', {
      params: { workspaceId, importBatchId: batch.id },
    });
  }

  describe('matching columns to a Type', () => {
    it('suggests which column fills the title and each field from the headings of a CSV', async () => {
      await newMember();

      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes: fleetCsv(),
      });

      expect(
        preview.columns.map(({ heading, suggestedTarget }) => [heading, suggestedTarget]),
      ).toEqual([
        ['Name', 'title'],
        ['Make', 'make'],
        ['Year', 'year'],
        ['Registration expires on', 'registrationExpiresOn'],
      ]);
      expect(preview.mapping).toEqual(FLEET_MAPPING);
      expect(preview.rows.map(({ title }) => title)).toEqual(FLEET.map(([title]) => title));
    });

    it('reads an Excel workbook the same way, a date cell included', async () => {
      await newMember();
      const bytes = await xlsxBytes([
        HEADINGS,
        ['Family car', 'Skoda', 2019, new Date('2027-09-30T00:00:00Z')],
        ['Work van', 'Ford', 2016, new Date('2027-11-15T00:00:00Z')],
      ]);

      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'xlsx',
        bytes,
      });
      await importedSpreadsheet(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'xlsx',
        bytes,
        mapping: FLEET_MAPPING,
      });

      expect(preview).toMatchObject({ readyCount: 2, skippedCount: 0, mapping: FLEET_MAPPING });
      expect((await vehicles()).map(({ fields }) => fields.registrationExpiresOn).sort()).toEqual([
        '2027-09-30',
        '2027-11-15',
      ]);
    });

    it('reads a CSV a European spreadsheet saved, with semicolons and a byte-order mark', async () => {
      await newMember();
      const bytes = csvBytes([HEADINGS, ['Café', 'Citroën', 2015, '2027-12-01']], {
        delimiter: ';',
        byteOrderMark: true,
      });

      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes,
      });

      expect(preview.columns.map(({ heading }) => heading)).toEqual(HEADINGS);
      expect(preview.rows).toEqual([{ rowNumber: 2, title: 'Café', problems: [] }]);
    });

    it('imports with the mapping the user chose when the headings say nothing', async () => {
      await newMember();
      const bytes = csvBytes([
        ['A', 'B'],
        ['Mystery car', 'Lada'],
      ]);
      const upload = { typeKey: 'vehicle', format: 'csv' as const, bytes };

      const suggested = await previewedImport(me, workspaceId, upload);
      const chosen: ImportMapping = { title: 0, fields: { make: 1 } };
      await importedSpreadsheet(me, workspaceId, { ...upload, mapping: chosen });

      expect(suggested.mapping).toBeNull();
      expect((await vehicles()).map(({ title, fields }) => [title, fields.make])).toEqual([
        ['Mystery car', 'Lada'],
      ]);
    });

    it.each([
      ['a column the file does not have', { title: 0, fields: { make: 9 } }],
      ['a field the Type does not have', { title: 0, fields: { wingspan: 1 } }],
    ])('refuses a mapping that names %s', async (_name, mapping) => {
      await newMember();

      const response = await previewImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes: fleetCsv(),
        mapping,
      });

      expect(response.status).toBe(400);
      expect(((await response.json()) as ApiError).code).toBe('INVALID_IMPORT_MAPPING');
    });
  });

  describe('previewing before importing', () => {
    it('shows each row’s problems, naming the column and never the cell, and saves nothing', async () => {
      await newMember();

      const preview = await previewedImport(me, workspaceId, {
        ...fleetUpload([ROW_WITH_NO_NAME, ROW_WITH_UNREADABLE_YEAR, ROW_WITH_UNREADABLE_DATE]),
      });

      expect(preview).toMatchObject({ rowCount: 6, readyCount: 3, skippedCount: 3 });
      expect(preview.rows.filter(({ problems }) => problems.length > 0)).toEqual([
        { rowNumber: 5, title: null, problems: [{ target: 'title', problem: 'missing' }] },
        {
          rowNumber: 6,
          title: 'Old banger',
          problems: [{ target: 'year', problem: 'not_a_number' }],
        },
        {
          rowNumber: 7,
          title: 'Day-first car',
          problems: [{ target: 'registrationExpiresOn', problem: 'not_a_date' }],
        },
      ]);
      expect(JSON.stringify(preview.rows.flatMap(({ problems }) => problems))).not.toContain(
        'nineteen',
      );
      expect(await vehicles()).toEqual([]);
      expect(await timeline()).toEqual([]);
    });

    it('flags a date that looks like a typo rather than importing it', async () => {
      await newMember();
      const bytes = csvBytes([HEADINGS, ['Time machine', 'DeLorean', 1981, '2205-01-01']]);

      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes,
      });

      expect(preview.rows[0]?.problems).toEqual([
        { target: 'registrationExpiresOn', problem: 'looks_like_a_typo' },
      ]);
    });

    it('lists only the first rows of a long file but counts them all', async () => {
      await newMember();
      const rows = Array.from({ length: 150 }, (_, index) => [`Car ${String(index)}`]);

      const preview = await previewedImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes: csvBytes([['Name'], ...rows]),
      });

      expect(preview.rows).toHaveLength(100);
      expect(preview).toMatchObject({ rowCount: 150, readyCount: 150, skippedCount: 0 });
    });

    it('refuses a file that is not the kind of spreadsheet it was sent as', async () => {
      await newMember();

      const response = await previewImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'xlsx',
        bytes: fleetCsv(),
      });

      expect(response.status).toBe(400);
      expect(((await response.json()) as ApiError).code).toBe('UNREADABLE_SPREADSHEET');
    });

    it('refuses a spreadsheet with more rows than an import reads', async () => {
      await newMember();
      const rows = Array.from({ length: 1001 }, (_, index) => [`Car ${String(index)}`]);

      const response = await previewImport(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes: csvBytes([['Name'], ...rows]),
      });

      expect(response.status).toBe(413);
    });

    it('refuses a body that is not sent as raw bytes', async () => {
      await newMember();

      const response = await me.raw('POST', '/v1/workspaces/{workspaceId}/imports/preview', {
        params: { workspaceId },
        query: { typeKey: 'vehicle', format: 'csv' },
        body: { not: 'a spreadsheet' },
      });

      expect(response.status).toBe(415);
    });

    it('refuses a Type the workspace does not have', async () => {
      await newMember();

      const response = await previewImport(me, workspaceId, {
        typeKey: 'spaceship',
        format: 'csv',
        bytes: fleetCsv(),
      });

      expect(response.status).toBe(400);
    });
  });

  describe('importing as one batch', () => {
    it('makes a record for each row that can be imported and skips the rest', async () => {
      await newMember();

      const batch = await importedSpreadsheet(
        me,
        workspaceId,
        fleetUpload([ROW_WITH_NO_NAME, ROW_WITH_UNREADABLE_YEAR]),
      );

      expect(batch).toMatchObject({
        typeKey: 'vehicle',
        recordCount: 3,
        skippedCount: 2,
        isUndone: false,
      });
      const imported = await vehicles();
      expect(imported.map(({ title }) => title).sort()).toEqual([
        'Family car',
        'Weekend bike',
        'Work van',
      ]);
      expect(imported.find(({ title }) => title === 'Family car')?.fields).toEqual({
        make: 'Skoda',
        year: 2019,
        registrationExpiresOn: '2027-09-30',
      });
    });

    it('writes one Activity Timeline entry for the whole import, not one for each record', async () => {
      await newMember();

      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());

      const entries = await timeline();
      expect(entries).toEqual([
        expect.objectContaining({
          action: 'imported',
          recordId: null,
          recordTitle: null,
          importBatchId: batch.id,
          importedCount: 3,
          isUndoable: true,
          isUndone: false,
          actorUserId: expect.stringMatching(/./) as unknown,
        }),
      ]);
    });

    it('gives each imported record its Key dates and reminders like any new record', async () => {
      await newMember();
      // Both dates fall within the attention list's window of this day.
      omniva.clock.setTo(new Date('2027-10-20T09:00:00.000Z'));

      await importedSpreadsheet(me, workspaceId, fleetUpload());
      await omniva.recordChangesPassedOn();

      const dates = await upcomingDates();
      expect(dates.map(({ fieldKey }) => fieldKey)).toEqual([
        'registrationExpiresOn',
        'registrationExpiresOn',
      ]);
    });

    it('imports nothing when no row can be imported', async () => {
      await newMember();

      const response = await importSpreadsheet(me, workspaceId, {
        typeKey: 'vehicle',
        format: 'csv',
        bytes: csvBytes([HEADINGS, ROW_WITH_NO_NAME]),
        mapping: FLEET_MAPPING,
      });

      expect(response.status).toBe(400);
      expect(((await response.json()) as ApiError).code).toBe('NOTHING_TO_IMPORT');
      expect(await timeline()).toEqual([]);
    });

    it('makes one batch however often the same import is sent', async () => {
      await newMember();
      const key = randomUUID();

      const first = await importedSpreadsheet(me, workspaceId, fleetUpload(), key);
      const again = await importedSpreadsheet(me, workspaceId, fleetUpload(), key);

      expect(again).toEqual(first);
      expect(await vehicles()).toHaveLength(3);
      expect(await timeline()).toHaveLength(1);
    });

    it('refuses a viewer, who may not change the workspace’s records', async () => {
      await newMember();
      const viewer = await signedInUser(omniva);
      const shared = await sharedWorkspaceWith([
        { userId: (await currentSessionOf(me)).user.id, role: 'owner' },
        { userId: (await currentSessionOf(viewer)).user.id, role: 'viewer' },
      ]);

      const previewed = await previewImport(viewer, shared, fleetUpload());
      const imported = await importSpreadsheet(viewer, shared, fleetUpload());

      expect([previewed.status, imported.status]).toEqual([403, 403]);
    });
  });

  describe('undoing the whole import', () => {
    it('takes away every record the import made, with its Key dates', async () => {
      await newMember();
      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());
      await omniva.recordChangesPassedOn();

      const response = await undo(batch);
      await omniva.recordChangesPassedOn();

      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ...batch, isUndone: true });
      expect(await vehicles()).toEqual([]);
      expect(await upcomingDates()).toEqual([]);
    });

    it('notes the undoing on the timeline, and offers the import for undoing only once', async () => {
      await newMember();
      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());

      await undo(batch);

      const entries = await timeline();
      expect(
        entries.map(({ action, importBatchId, isUndoable, isUndone }) => [
          action,
          importBatchId,
          isUndoable,
          isUndone,
        ]),
      ).toEqual([
        ['import_undone', batch.id, false, true],
        ['imported', batch.id, false, true],
      ]);
    });

    it('stops offering the import for undoing once a record of it has been edited', async () => {
      await newMember();
      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());
      const [edited] = await vehicles();
      await me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: edited?.id ?? '' } },
        body: { title: 'Renamed since' },
      });

      const imports = (await timeline()).filter(({ action }) => action === 'imported');

      expect(
        imports.map(({ importBatchId, isUndoable, isUndone }) => [
          importBatchId,
          isUndoable,
          isUndone,
        ]),
      ).toEqual([[batch.id, false, false]]);
    });

    it('refuses to undo an import twice', async () => {
      await newMember();
      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());
      await undo(batch);

      const second = await undo(batch);

      expect(second.status).toBe(409);
      expect(((await second.json()) as ApiError).code).toBe('IMPORT_BATCH_UNDONE');
    });

    it('refuses to undo, changing nothing, once a record of the import has been edited', async () => {
      await newMember();
      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());
      const [edited] = await vehicles();
      await me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: edited?.id ?? '' } },
        body: { title: 'Renamed since' },
      });

      const response = await undo(batch);

      expect(response.status).toBe(409);
      expect(((await response.json()) as ApiError).code).toBe('RECORDS_CHANGED_SINCE');
      expect(await vehicles()).toHaveLength(3);
      expect((await timeline()).map(({ action }) => action)).toEqual(['updated', 'imported']);
    });

    it('does not find an import of another workspace', async () => {
      await newMember();
      const batch = await importedSpreadsheet(me, workspaceId, fleetUpload());
      const stranger = await signedInUser(omniva);
      const strangersWorkspace = (await currentSessionOf(stranger)).personalWorkspace.id;

      const response = await stranger.raw(
        'POST',
        '/v1/workspaces/{workspaceId}/imports/{importBatchId}/undo',
        { params: { workspaceId: strangersWorkspace, importBatchId: batch.id } },
      );

      expect(response.status).toBe(404);
      expect(await vehicles()).toHaveLength(3);
    });
  });
});
