import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PNG_BYTES, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { sharedWorkspaceWith } from './support/shared-workspace.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** A word no other test has used, so a search finds only what this test made. */
function uniqueWord(): string {
  return `w${randomUUID().replaceAll('-', '').slice(0, 12)}`;
}

interface Filters {
  readonly typeKey?: string;
  readonly tag?: string;
}

/** Search and smart views (spec I127–I129, D5): the whole workspace, found in seconds. */
describe('search and smart views', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newRecord(
    typeKey: string,
    title: string,
    extra: {
      fields?: Record<string, string>;
      tags?: string[];
      customFields?: { label: string; value: string }[];
    } = {},
  ) {
    const { data } = await me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, ...extra, fields: extra.fields ?? {} },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    return data.id;
  }

  async function search(q: string, filters: Filters = {}) {
    const { data, response } = await me.api.GET('/v1/workspaces/{workspaceId}/search', {
      params: { path: { workspaceId }, query: { q, ...filters } },
    });
    return { hits: data?.hits ?? [], status: response.status };
  }

  async function foundRecordIds(q: string, filters: Filters = {}): Promise<string[]> {
    const { hits } = await search(q, filters);
    return hits.flatMap((hit) => (hit.kind === 'record' ? [hit.recordId] : []));
  }

  async function link(fromId: string, toId: string, relationship: 'covers' | 'related_to') {
    await me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: fromId } },
      body: { toRecordId: toId, relationship },
    });
  }

  async function capture(text: string, fileIds: string[] = []) {
    const { data } = await me.api.POST('/v1/workspaces/{workspaceId}/captures', {
      params: { path: { workspaceId } },
      body: { text, ...(fileIds.length > 0 && { fileIds }) },
    });
    if (!data) throw new Error('The capture was not made');
    return data;
  }

  it('finds a record by its title, even from the start of a word', async () => {
    const word = uniqueWord();
    const car = await newRecord('vehicle', `${word} hatchback`);

    expect(await foundRecordIds(word)).toEqual([car]);
    expect(await foundRecordIds(word.slice(0, 6))).toContain(car);
    expect(await foundRecordIds(`${word} hatch`)).toEqual([car]);
    expect(await foundRecordIds(`${word} lorry`)).toEqual([]);
  });

  it('finds a record by its Type, a tag, a field and a custom field', async () => {
    const word = uniqueWord();
    const policy = await newRecord('insurance_policy', `Policy ${word}`, {
      fields: { insurer: `Insurer${word}` },
      tags: [`tag${word}`],
      customFields: [{ label: 'Agent', value: `Agent${word}` }],
    });

    expect(await foundRecordIds(`Insurer${word}`)).toEqual([policy]);
    expect(await foundRecordIds(`tag${word}`)).toEqual([policy]);
    expect(await foundRecordIds(`Agent${word}`)).toEqual([policy]);
    expect(await foundRecordIds(`insurance policy ${word}`)).toEqual([policy]);
  });

  it('narrows a search to one Type or one tag', async () => {
    const word = uniqueWord();
    const car = await newRecord('vehicle', `${word} car`, { tags: [`blue${word}`] });
    const policy = await newRecord('insurance_policy', `${word} policy`);

    expect((await foundRecordIds(word)).sort()).toEqual([car, policy].sort());
    expect(await foundRecordIds(word, { typeKey: 'vehicle' })).toEqual([car]);
    expect(await foundRecordIds(word, { tag: `blue${word}` })).toEqual([car]);
  });

  it('finds a record through the titles of the records linked to it, from either side', async () => {
    const word = uniqueWord();
    const machine = await newRecord('vehicle', `Washing machine ${word}`);
    const warranty = await newRecord('insurance_policy', 'Five-year cover');
    const stranger = await newRecord('insurance_policy', 'Other cover');
    expect(await foundRecordIds(word)).toEqual([machine]);

    await link(warranty, machine, 'covers');

    expect((await foundRecordIds(word)).sort()).toEqual([machine, warranty].sort());
    expect(await foundRecordIds(word)).not.toContain(stranger);

    // A rename of the linked record moves the match with it.
    await me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId: machine } },
      body: { title: 'Dishwasher' },
    });
    expect(await foundRecordIds(word)).toEqual([]);
  });

  it('shows each record found with the files attached to it and the records linked to it', async () => {
    const word = uniqueWord();
    const car = await newRecord('vehicle', `${word} wagon`);
    const policy = await newRecord('insurance_policy', 'Car policy');
    await link(policy, car, 'covers');
    const photo = await uploadedFile(me, workspaceId, {
      name: 'wagon.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: car,
    });

    const { hits } = await search(word);

    // The policy is found too, through the title of the car it covers.
    expect(hits.filter((hit) => hit.kind === 'record' && hit.recordId === car)).toEqual([
      expect.objectContaining({
        kind: 'record',
        recordId: car,
        files: [expect.objectContaining({ id: photo.id, name: 'wagon.png' })],
        links: [expect.objectContaining({ id: policy, title: 'Car policy' })],
      }),
    ]);
  });

  it('still finds a record that was archived', async () => {
    const word = uniqueWord();
    const car = await newRecord('vehicle', `${word} sold`);
    await me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId, recordId: car } },
    });

    const { hits } = await search(word);

    expect(hits).toEqual([expect.objectContaining({ recordId: car, isArchived: true })]);
  });

  it('finds a Capture while it waits in the Inbox, without making a record, and the record once sorted', async () => {
    const word = uniqueWord();
    const photo = await uploadedFile(me, workspaceId, {
      name: 'quote.png',
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    const made = await capture(`Garage quote ${word}`, [photo.id]);

    const { hits } = await search(word);

    expect(hits).toEqual([
      expect.objectContaining({
        kind: 'capture',
        captureId: made.id,
        text: `Garage quote ${word}`,
        files: [expect.objectContaining({ id: photo.id })],
      }),
    ]);

    const sorted = await me.raw('POST', '/v1/workspaces/{workspaceId}/captures/{captureId}/sort', {
      params: { workspaceId, captureId: made.id },
      body: { typeKey: 'insurance_policy', title: `Quote ${word}`, fields: {} },
    });
    expect(sorted.status).toBe(201);
    expect((await search(word)).hits.map(({ kind }) => kind)).toEqual(['record']);
  });

  it('never finds a Sensitive field value, which only its record can show', async () => {
    const number = `P${uniqueWord()}`;
    await newRecord('passport', 'My passport', {
      fields: { documentNumber: number, issuingCountry: 'NL', expiresOn: '2032-01-01' },
    });

    expect((await search(number)).hits).toEqual([]);
  });

  describe('identifiers with punctuation', () => {
    /** Digits no other test has used, so a part of an identifier finds only this record. */
    function uniqueDigits(): string {
      return String(Math.floor(Math.random() * 9_000_000) + 1_000_000);
    }

    it.each([
      ['a plate with a hyphen', '-'],
      ['a number with slashes', '/'],
      ['a number with dots', '.'],
    ])('finds %s whole, by its parts and with its punctuation left out', async (_name, mark) => {
      const letters = uniqueWord();
      const digits = uniqueDigits();
      const identifier = `${letters}${mark}${digits}`;
      const id = await newRecord('vehicle', 'Family wagon', {
        fields: { registrationNumber: identifier },
      });

      for (const query of [
        identifier,
        identifier.toUpperCase(),
        letters,
        digits,
        `${letters}${digits}`,
        `${letters}${mark}${digits.slice(0, 3)}`,
      ]) {
        expect(await foundRecordIds(query), query).toEqual([id]);
      }
    });

    it('finds a serial number by its parts, in a field of an appliance', async () => {
      const letters = uniqueWord();
      const digits = uniqueDigits();
      const id = await newRecord('appliance', 'Washer', {
        fields: { serialNumber: `${letters}-${digits}` },
      });

      expect(await foundRecordIds(digits)).toEqual([id]);
      expect(await foundRecordIds(`${letters}-${digits}`)).toEqual([id]);
    });

    it('finds an identifier in a title and in a custom field', async () => {
      const titled = [uniqueWord(), uniqueDigits()] as const;
      const custom = [uniqueWord(), uniqueDigits()] as const;
      const fromTitle = await newRecord('vehicle', `Receipt ${titled[0]}-${titled[1]}`);
      const fromField = await newRecord('vehicle', 'Washer', {
        customFields: [{ label: 'Serial', value: `${custom[0]}-${custom[1]}` }],
      });

      expect(await foundRecordIds(titled[1])).toEqual([fromTitle]);
      expect(await foundRecordIds(`${custom[0]}${custom[1]}`)).toEqual([fromField]);
    });

    it('finds a Capture by the digits of a hyphenated identifier', async () => {
      const letters = uniqueWord();
      const digits = uniqueDigits();
      await capture(`Plate ${letters}-${digits}`);

      for (const query of [`${letters}-${digits}`, digits, `${letters}${digits}`]) {
        const { hits } = await search(query);
        expect(
          hits.map(({ kind }) => kind),
          query,
        ).toEqual(['capture']);
      }
    });

    it('still keeps a Sensitive identifier out, whole or in parts', async () => {
      const letters = uniqueWord();
      const digits = uniqueDigits();
      await newRecord('passport', 'My passport', {
        fields: {
          documentNumber: `${letters}-${digits}`,
          issuingCountry: 'NL',
          expiresOn: '2032-01-01',
        },
      });

      for (const query of [`${letters}-${digits}`, letters, digits, `${letters}${digits}`]) {
        expect((await search(query)).hits, query).toEqual([]);
      }
    });
  });

  it('refuses a search with no words, and finds nothing for only symbols', async () => {
    expect((await search('   ')).status).toBe(400);
    expect((await search('?!')).hits).toEqual([]);
  });

  describe('smart views', () => {
    async function save(name: string, query: { q: string; typeKey?: string; tag?: string }) {
      return me.api.POST('/v1/workspaces/{workspaceId}/smart-views', {
        params: { path: { workspaceId } },
        body: { name, query },
      });
    }

    async function views(user = me) {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/smart-views', {
        params: { path: { workspaceId } },
      });
      return data?.views ?? [];
    }

    it('are saved by name, listed, and deleted', async () => {
      const word = uniqueWord();
      const saved = await save(`Cars ${word}`, { q: word, typeKey: 'vehicle' });
      expect(saved.response.status).toBe(201);

      expect(await views()).toContainEqual({
        id: saved.data?.id,
        name: `Cars ${word}`,
        query: { q: word, typeKey: 'vehicle' },
      });

      const removed = await me.api.DELETE('/v1/workspaces/{workspaceId}/smart-views/{viewId}', {
        params: { path: { workspaceId, viewId: saved.data?.id ?? '' } },
      });
      expect(removed.response.status).toBe(204);
      expect((await views()).map(({ id }) => id)).not.toContain(saved.data?.id);
    });

    it('keep the question, so running one finds what is there now', async () => {
      const word = uniqueWord();
      const saved = await save('Lookups', { q: word });
      const first = await newRecord('vehicle', `${word} first`);
      const view = (await views()).find(({ id }) => id === saved.data?.id);

      expect(await foundRecordIds(view?.query.q ?? '')).toEqual([first]);
      const second = await newRecord('vehicle', `${word} second`);
      expect((await foundRecordIds(view?.query.q ?? '')).sort()).toEqual([first, second].sort());
    });

    it('are the member own: another member of the workspace does not see them', async () => {
      const [first, second] = await Promise.all([signedInUser(omniva), signedInUser(omniva)]);
      const [firstSession, secondSession] = await Promise.all([
        currentSessionOf(first),
        currentSessionOf(second),
      ]);
      const shared = await sharedWorkspaceWith([
        { userId: firstSession.user.id, role: 'editor' },
        { userId: secondSession.user.id, role: 'editor' },
      ]);
      const saved = await first.api.POST('/v1/workspaces/{workspaceId}/smart-views', {
        params: { path: { workspaceId: shared } },
        body: { name: 'Mine alone', query: { q: 'anything' } },
      });
      const seenBy = async (user: Visitor) =>
        (
          await user.api.GET('/v1/workspaces/{workspaceId}/smart-views', {
            params: { path: { workspaceId: shared } },
          })
        ).data?.views.map(({ id }) => id);

      expect(await seenBy(first)).toEqual([saved.data?.id]);
      expect(await seenBy(second)).toEqual([]);
    });

    it('refuse an empty name or an empty question', async () => {
      expect((await save('  ', { q: 'x' })).response.status).toBe(400);
      expect((await save('Name', { q: '  ' })).response.status).toBe(400);
    });
  });
});
