import { TypeDefinitionSchema } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

// The harness clock starts on 1 March 2027.
const IN_THREE_DAYS = '2027-03-04';

const BICYCLE = {
  name: 'Bicycle',
  block: 'item',
  homeModule: 'assets',
  fields: [
    { label: 'Frame size', kind: 'number' },
    { label: 'Next service', kind: 'date', isKeyDate: true },
  ],
} as const;

/** A Bicycle that has not been made yet: "Bicycle" first, then "Bicycle 2" and so on, as names are unique. */
let bicyclesMade = 0;
function nextBicycle(): Omit<typeof BICYCLE, 'name'> & { readonly name: string } {
  bicyclesMade += 1;
  return { ...BICYCLE, name: bicyclesMade === 1 ? 'Bicycle' : `Bicycle ${String(bicyclesMade)}` };
}

/** The user's own Types, tags and custom fields, traced through a Bicycle (spec C31–C33). */
describe('Custom types, custom fields and tags', () => {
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

  async function createType(body: Record<string, unknown> = nextBicycle()) {
    return me.api.POST('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId } },
      // The tests also send what the schema refuses.
      body: body as never,
    });
  }

  async function createdType(body: Record<string, unknown> = nextBicycle()) {
    const { data } = await createType(body);
    if (!data) throw new Error('The custom Type was not created');
    return data;
  }

  async function createRecord(body: Record<string, unknown>) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: body as never,
    });
  }

  async function listTypes(visitor: Visitor = me, id: string = workspaceId) {
    return visitor.api.GET('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId: id } },
    });
  }

  async function titlesIn(module: string, tag?: string): Promise<readonly string[]> {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: {
        path: { workspaceId },
        query: { module, ...(tag !== undefined && { tag }) } as never,
      },
    });
    return data?.records.map(({ title }) => title) ?? [];
  }

  describe('a custom Type', () => {
    it('is stored in the one definition shape built-in Types use, on the building block the user chose', async () => {
      const type = await createdType();
      const listed = await listTypes();

      expect(TypeDefinitionSchema.safeParse(type).success).toBe(true);
      expect(type).toMatchObject({ name: 'Bicycle', block: 'item', homeModule: 'assets' });
      expect(type.key).toMatch(/^custom_/);
      expect(type.keyDateFields).toHaveLength(1);
      expect(listed.data?.types).toContainEqual(type);
      expect(listed.data?.types.map(({ key }) => key)).toContain('vehicle');
    });

    it('makes records that live in its module, owned like any other Item, with their own fields', async () => {
      const type = await createdType();
      const [frameSize] = type.fields;
      const title = `Commuter bike ${crypto.randomUUID()}`;

      const created = await createRecord({
        typeKey: type.key,
        title,
        fields: { [frameSize?.key ?? '']: 56 },
      });

      expect(created.response.status).toBe(201);
      expect(created.data).toMatchObject({ homeModule: 'assets', lifecycleState: 'owned' });
      expect(await titlesIn('assets')).toContain(title);
    });

    it('gives its Key dates reminders and a place on the attention list, as a built-in Type’s do', async () => {
      const type = await createdType();
      const [, nextService] = type.fields;
      const serviceKey = nextService?.key ?? '';
      const title = `Serviced bike ${crypto.randomUUID()}`;

      const created = await createRecord({
        typeKey: type.key,
        title,
        fields: { [serviceKey]: IN_THREE_DAYS },
        reminderRules: [{ keyDateField: serviceKey, daysBefore: 7 }],
      });
      await omniva.recordChangesPassedOn();
      const attention = await me.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
        params: { path: { workspaceId } },
      });

      expect(created.data?.reminderRules).toEqual([{ keyDateField: serviceKey, daysBefore: 7 }]);
      expect(attention.data?.upcoming.map((item) => item.recordId)).toContain(created.data?.id);
    });

    it('gives a record the default reminder chosen for a Key date, when the record sets none of its own', async () => {
      const type = await createdType({
        ...nextBicycle(),
        fields: [{ label: 'Next service', kind: 'date', isKeyDate: true, reminderDaysBefore: 7 }],
      });
      const serviceKey = type.fields[0]?.key ?? '';

      const created = await createRecord({
        typeKey: type.key,
        title: `Reminded bike ${crypto.randomUUID()}`,
        fields: { [serviceKey]: IN_THREE_DAYS },
      });

      expect(type.defaultReminderRules).toEqual([{ keyDateField: serviceKey, daysBefore: 7 }]);
      expect(created.data?.reminderRules).toEqual([{ keyDateField: serviceKey, daysBefore: 7 }]);
    });

    it('refuses a field of the wrong kind, or one it does not have, in a record of the Type', async () => {
      const type = await createdType();
      const [frameSize] = type.fields;

      const wrongKind = await createRecord({
        typeKey: type.key,
        title: 'Bike',
        fields: { [frameSize?.key ?? '']: 'large' },
      });
      const unknown = await createRecord({
        typeKey: type.key,
        title: 'Bike',
        fields: { colour: 'red' },
      });

      expect([wrongKind.response.status, unknown.response.status]).toEqual([400, 400]);
    });

    it('repeats its first Key date when it is an Event, so a record of it can be made to repeat', async () => {
      const type = await createdType({
        name: 'Choir practice',
        block: 'event',
        homeModule: 'social',
        fields: [
          { label: 'Rehearsal', kind: 'date', isKeyDate: true },
          { label: 'Concert', kind: 'date', isKeyDate: true },
        ],
      });
      const [rehearsal] = type.fields;

      const created = await createRecord({
        typeKey: type.key,
        title: 'Thursday rehearsal',
        fields: { [rehearsal?.key ?? '']: IN_THREE_DAYS },
        recurrence: { rule: 'FREQ=WEEKLY' },
      });

      expect(type.recurringKeyDateField).toBe(rehearsal?.key);
      expect((await listTypes()).data?.types).toContainEqual(type);
      expect(created.response.status).toBe(201);
      expect(created.data?.recurrence).toEqual({ rule: 'FREQ=WEEKLY;INTERVAL=1' });
    });

    it('does not repeat when it is not an Event', async () => {
      const type = await createdType();

      expect(type.recurringKeyDateField).toBeUndefined();
    });

    it('can sit in the general area when it fits no module', async () => {
      const type = await createdType({
        name: 'Warranty claim',
        block: 'note',
        homeModule: 'general',
        fields: [],
      });
      const title = `Odd one ${crypto.randomUUID()}`;

      await createRecord({ typeKey: type.key, title, fields: {} });

      expect(type.homeModule).toBe('general');
      expect(await titlesIn('general')).toEqual([title]);
    });

    it.each([
      [
        'a Key date on a field that is not a date',
        { fields: [{ label: 'Colour', kind: 'text', isKeyDate: true }] },
      ],
      [
        'two fields called the same',
        {
          fields: [
            { label: 'Size', kind: 'text' },
            { label: ' size ', kind: 'number' },
          ],
        },
      ],
      [
        'a default reminder on a field that is not a Key date',
        { fields: [{ label: 'Bought on', kind: 'date', reminderDaysBefore: 7 }] },
      ],
      [
        'a default reminder further out than two years',
        {
          fields: [{ label: 'Due', kind: 'date', isKeyDate: true, reminderDaysBefore: 731 }],
        },
      ],
      ['a building block Omniva does not use yet', { block: 'measurement' }],
      ['no name', { name: '   ' }],
    ])('is refused with %s, and nothing is created', async (_case, change) => {
      const before = await listTypes();

      const attempt = await createType({ ...BICYCLE, ...change });
      const after = await listTypes();

      expect(attempt.response.status).toBe(400);
      expect(after.data?.types).toEqual(before.data?.types);
    });

    it('is the workspace’s own: another workspace cannot list it or make records of it', async () => {
      const type = await createdType();
      const stranger = await signedInUser(omniva);
      const strangersWorkspace = (await currentSessionOf(stranger)).personalWorkspace.id;

      const listed = await listTypes(stranger, strangersWorkspace);
      const attempt = await stranger.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId: strangersWorkspace } },
        body: { typeKey: type.key, title: 'Stolen', fields: {} },
      });

      expect(listed.data?.types.map(({ key }) => key)).not.toContain(type.key);
      expect(attempt.response.status).toBe(400);
      expect(attempt.error?.code).toBe('UNKNOWN_TYPE');
    });
  });

  describe('tags', () => {
    async function vehicleTitled(title: string, tags?: string[]) {
      const { data } = await createRecord({
        typeKey: 'vehicle',
        title,
        fields: {},
        ...(tags !== undefined && { tags }),
      });
      if (!data) throw new Error('The vehicle was not created');
      return data;
    }

    it('are kept trimmed, in lower case and once each', async () => {
      const car = await vehicleTitled('Tagged car', ['  Family ', 'family', 'Road Trip']);

      expect(car.tags).toEqual(['family', 'road trip']);
    });

    it('find the records carrying them, whatever their Type or module', async () => {
      const tag = `tag-${crypto.randomUUID()}`;
      const car = `Car ${crypto.randomUUID()}`;
      const task = `Task ${crypto.randomUUID()}`;
      await vehicleTitled(car, [tag]);
      await createRecord({ typeKey: 'task', title: task, fields: {}, tags: [tag.toUpperCase()] });
      await vehicleTitled(`Untagged ${crypto.randomUUID()}`);

      expect(await titlesIn('assets', tag)).toEqual([car]);
      expect(await titlesIn('productivity', tag)).toEqual([task]);
    });

    it('can be changed on a record, which is noted once, and an edit that changes nothing is not noted', async () => {
      const car = await vehicleTitled('Tag changes');
      const update = (tags: string[]) =>
        me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
          params: { path: { workspaceId, recordId: car.id } },
          body: { tags },
        });
      const historyLength = async () =>
        (
          await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/history', {
            params: { path: { workspaceId, recordId: car.id } },
          })
        ).data?.entries.length;
      const start = await historyLength();

      const changed = await update(['Winter']);
      const unchanged = await update(['winter']);

      expect(changed.data?.tags).toEqual(['winter']);
      expect(unchanged.response.status).toBe(200);
      expect(await historyLength()).toBe((start ?? 0) + 1);
    });

    it('are refused when empty or too long', async () => {
      const tooLong = await createRecord({
        typeKey: 'vehicle',
        title: 'Car',
        fields: {},
        tags: ['x'.repeat(41)],
      });
      const empty = await createRecord({
        typeKey: 'vehicle',
        title: 'Car',
        fields: {},
        tags: [''],
      });

      expect([tooLong.response.status, empty.response.status]).toEqual([400, 400]);
    });
  });

  describe('custom fields on a record', () => {
    it('hold a label and a value the Type has no field for, on any record', async () => {
      const created = await createRecord({
        typeKey: 'vehicle',
        title: 'Custom-fielded car',
        fields: {},
        customFields: [
          { label: 'Parking space', value: 'B-14' },
          { label: 'Spare keys', value: 2 },
        ],
      });
      const fetched = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: created.data?.id ?? '' } },
      });

      expect(fetched.data?.customFields).toEqual([
        { label: 'Parking space', value: 'B-14' },
        { label: 'Spare keys', value: 2 },
      ]);
    });

    it('can be replaced on a record', async () => {
      const created = await createRecord({
        typeKey: 'vehicle',
        title: 'Changing custom fields',
        fields: {},
        customFields: [{ label: 'Spare keys', value: 2 }],
      });
      const updated = await me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: created.data?.id ?? '' } },
        body: { customFields: [{ label: 'Spare keys', value: 3 }] },
      });

      expect(updated.data?.customFields).toEqual([{ label: 'Spare keys', value: 3 }]);
    });

    it.each([
      [
        'a label given twice',
        [
          { label: 'Keys', value: 1 },
          { label: ' keys ', value: 2 },
        ],
      ],
      ['an empty label', [{ label: '', value: 1 }]],
      ['an empty value', [{ label: 'Keys', value: '' }]],
      ['a value that is neither text nor a number', [{ label: 'Keys', value: true }]],
    ])('are refused with %s', async (_case, customFields) => {
      const attempt = await createRecord({
        typeKey: 'vehicle',
        title: 'Refused custom fields',
        fields: {},
        customFields,
      });

      expect(attempt.response.status).toBe(400);
    });
  });
});
