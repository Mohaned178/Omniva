import { unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PDF_BYTES, PNG_BYTES, scannedFile, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const TODAY = new Date('2027-03-01T09:00:00Z');

/** Documents: Identity documents, smart views and packs of files (spec H1, stories 88–90). */
describe('documents', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;
  let mePersonId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    omniva.clock.setTo(TODAY);
    me = await signedInUser(omniva);
    const session = await currentSessionOf(me);
    workspaceId = session.personalWorkspace.id;
    mePersonId = session.personalWorkspace.mePersonId;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newRecord(typeKey: string, title: string, fields: Record<string, string> = {}) {
    const { data } = await me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    return data.id;
  }

  async function documentsIn(view?: 'expiring_soon' | 'without_link' | 'recently_added') {
    const { data, response } = await me.api.GET('/v1/workspaces/{workspaceId}/documents', {
      params: { path: { workspaceId }, query: view === undefined ? {} : { view } },
    });
    if (!data) throw new Error(`The documents were refused: ${String(response.status)}`);
    return data.records.map(({ title }) => title);
  }

  function link(
    fromId: string,
    toId: string,
    relationship: 'attached_to' | 'involves' | 'part_of',
  ) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: fromId } },
      body: { toRecordId: toId, relationship },
    });
  }

  describe('smart views', () => {
    it('shows the documents about to expire, soonest first, and not those long off or already expired', async () => {
      await newRecord('passport', 'Passport due in a month', { expiresOn: '2027-03-31' });
      await newRecord('driving_licence', 'Licence due in a fortnight', { expiresOn: '2027-03-15' });
      await newRecord('id_card', 'ID card due in years', { expiresOn: '2031-01-01' });
      await newRecord('residence_permit', 'Permit that has lapsed', { expiresOn: '2027-02-01' });
      await newRecord('document', 'Note with no expiry');

      const expiringSoon = await documentsIn('expiring_soon');

      expect(expiringSoon).toEqual(['Licence due in a fortnight', 'Passport due in a month']);
    });

    it('shows the documents that no other record is linked to, and not a Holder as such a link', async () => {
      await newRecord('contract', 'Lonely contract');
      const tied = await newRecord('contract', 'Contract tied to a car');
      const car = await newRecord('vehicle', 'Family car');
      const passport = await newRecord('passport', 'My passport', { expiresOn: '2032-01-01' });
      await link(tied, car, 'attached_to');
      await link(passport, mePersonId, 'involves');

      const withoutLink = await documentsIn('without_link');

      expect(withoutLink).toContain('Lonely contract');
      expect(withoutLink).not.toContain('Contract tied to a car');
      expect(withoutLink).toContain('My passport');
    });

    it('shows the newest documents first as recently added', async () => {
      omniva.clock.advanceBy(60_000);
      await newRecord('document', 'Added first');
      omniva.clock.advanceBy(60_000);
      await newRecord('document', 'Added last');

      const recentlyAdded = await documentsIn('recently_added');

      expect(recentlyAdded.slice(0, 2)).toEqual(['Added last', 'Added first']);
    });

    it('finds documents by Type and by tag, with every kind of document on the plain list', async () => {
      await newRecord('warranty_document', 'Kettle warranty');

      const { data: byType } = await me.api.GET('/v1/workspaces/{workspaceId}/documents', {
        params: { path: { workspaceId }, query: { typeKey: 'warranty_document' } },
      });

      expect(byType?.records.map(({ title }) => title)).toEqual(['Kettle warranty']);
      expect(await documentsIn()).toContain('Kettle warranty');
      expect(await documentsIn()).not.toContain('Family car');
    });
  });

  describe('packs of documents', () => {
    async function attachedFile(recordId: string, name: string, mediaType: string, bytes: Buffer) {
      const upload = await uploadedFile(me, workspaceId, { name, mediaType, bytes, recordId });
      return scannedFile(me, workspaceId, upload.id);
    }

    function packOf(recordId: string) {
      return me.raw('GET', '/v1/workspaces/{workspaceId}/records/{recordId}/files.zip', {
        params: { workspaceId, recordId },
      });
    }

    it("downloads a record's files, and the files of the documents linked to it, as one ZIP", async () => {
      const car = await newRecord('vehicle', 'Pack car');
      const policy = await newRecord('contract', 'Pack policy');
      const unrelated = await newRecord('contract', 'Unrelated contract');
      await link(policy, car, 'attached_to');
      await attachedFile(car, 'photo.png', 'image/png', PNG_BYTES);
      await attachedFile(policy, 'policy.pdf', 'application/pdf', PDF_BYTES);
      await attachedFile(unrelated, 'other.pdf', 'application/pdf', PDF_BYTES);

      const response = await packOf(car);
      const entries = unzipSync(new Uint8Array(await response.arrayBuffer()));

      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe('application/zip');
      expect(response.headers.get('content-disposition')).toContain('attachment');
      expect(Object.keys(entries).sort()).toEqual(['photo.png', 'policy.pdf']);
      expect(Buffer.from(entries['policy.pdf'] ?? [])).toEqual(PDF_BYTES);
    });

    it('downloads the documents of a Plan together', async () => {
      const trip = await newRecord('trip', 'Lisbon trip');
      const booking = await newRecord('document', 'Booking');
      await link(booking, trip, 'part_of');
      await attachedFile(booking, 'flight.pdf', 'application/pdf', PDF_BYTES);

      const response = await packOf(trip);
      const entries = unzipSync(new Uint8Array(await response.arrayBuffer()));

      expect(Object.keys(entries)).toEqual(['flight.pdf']);
    });

    it('keeps two files of one name apart in the ZIP', async () => {
      const car = await newRecord('vehicle', 'Twin car');
      await attachedFile(car, 'scan.png', 'image/png', PNG_BYTES);
      await attachedFile(car, 'scan.png', 'image/png', PNG_BYTES);

      const entries = unzipSync(new Uint8Array(await (await packOf(car)).arrayBuffer()));

      expect(Object.keys(entries).sort()).toEqual(['scan (2).png', 'scan.png']);
    });

    it('leaves out a file that was never cleared by the scan', async () => {
      const car = await newRecord('vehicle', 'Scanned car');
      await attachedFile(car, 'clean.png', 'image/png', PNG_BYTES);
      await omniva.stopWorker();
      await uploadedFile(me, workspaceId, {
        name: 'unscanned.png',
        mediaType: 'image/png',
        bytes: PNG_BYTES,
        recordId: car,
      });

      const entries = unzipSync(new Uint8Array(await (await packOf(car)).arrayBuffer()));
      await omniva.startWorker();

      expect(Object.keys(entries)).toEqual(['clean.png']);
    });

    it('refuses a record that is not in the workspace', async () => {
      const response = await packOf('00000000-0000-4000-8000-000000000000');

      expect(response.status).toBe(404);
    });
  });
});
