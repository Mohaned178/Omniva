import { builtInTypeWording, type TypeDefinition } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** What the spec lists for each module (Domain model, MVP built-in Types) and each one's building block. */
const SPEC_TYPES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  documents: {
    document: 'document',
    passport: 'document',
    id_card: 'document',
    driving_licence: 'document',
    residence_permit: 'document',
    contract: 'document',
    receipt_or_invoice: 'document',
    warranty_document: 'document',
  },
  assets: {
    vehicle: 'item',
    electronics: 'item',
    appliance: 'item',
    furniture: 'item',
    valuable: 'item',
    maintenance: 'event',
    disposal: 'event',
  },
  subscriptions: {
    subscription: 'obligation',
    insurance_policy: 'obligation',
    membership: 'obligation',
    service_contract: 'obligation',
    free_trial: 'obligation',
  },
  finance: { cost: 'money_record', loan: 'obligation', bill: 'obligation' },
  home: { property: 'item', rent_or_mortgage: 'obligation', utility: 'obligation' },
  productivity: { task: 'task' },
  travel: { trip: 'plan', booking: 'event' },
  social: { person: 'person' },
};

/** The default reminders spec D47 names: identity documents months ahead, a trial days ahead, annual renewals 30 days. */
const DEFAULT_REMINDERS: Readonly<Record<string, readonly (readonly [string, number])[]>> = {
  passport: [['expiresOn', 180]],
  id_card: [['expiresOn', 180]],
  driving_licence: [['expiresOn', 180]],
  residence_permit: [['expiresOn', 180]],
  free_trial: [['trialEndsOn', 3]],
  subscription: [['renewsOn', 30]],
  insurance_policy: [['renewsOn', 30]],
  membership: [['renewsOn', 30]],
  service_contract: [['renewsOn', 30]],
  contract: [['endsOn', 30]],
  warranty_document: [['expiresOn', 30]],
  document: [['expiresOn', 30]],
  electronics: [['warrantyExpiresOn', 30]],
  appliance: [
    ['warrantyExpiresOn', 30],
    ['serviceDueOn', 30],
  ],
  furniture: [['warrantyExpiresOn', 30]],
  valuable: [['valuationDueOn', 30]],
  loan: [
    ['nextPaymentOn', 3],
    ['endsOn', 30],
  ],
  bill: [['dueOn', 3]],
  rent_or_mortgage: [
    ['nextPaymentOn', 3],
    ['endsOn', 30],
  ],
  utility: [['nextBillOn', 3]],
  task: [['dueOn', 1]],
  trip: [['startsOn', 7]],
  booking: [['startsAt', 1]],
};

/** The shared English words (packages/schemas): what the user reads in place of each Type and field. */
const WORDING = {
  types: builtInTypeWording as Record<
    string,
    { name: string; add: string; new: string; fields: Record<string, string> }
  >,
};

/** The built-in Type packs (spec C28–C30, D47; ticket 10). */
describe('the built-in Type packs', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;
  let types: readonly TypeDefinition[];

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/types', {
      params: { path: { workspaceId } },
    });
    types = data?.types ?? [];
  });
  afterAll(async () => {
    await omniva.stop();
  });

  function create(typeKey: string, fields: Record<string, string | number> = {}) {
    return me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title: `A ${typeKey}`, fields },
    });
  }

  async function listed(module: string, archived = false): Promise<readonly string[]> {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId }, query: { module: module as 'assets', archived } },
    });
    return data?.records.map(({ id }) => id) ?? [];
  }

  describe.each(Object.entries(SPEC_TYPES))('the %s pack', (module, expected) => {
    it('offers exactly the spec’s Types, each on its building block, at home in the module', () => {
      const inPack = types.filter(({ homeModule }) => homeModule === module);

      expect(Object.fromEntries(inPack.map(({ key, block }) => [key, block]))).toEqual(expected);
    });

    it.each(Object.keys(expected))('creates a %s in its home module', async (typeKey) => {
      const { data, response } = await create(typeKey);

      expect(response.status).toBe(201);
      expect(data?.homeModule).toBe(module);
      expect(await listed(module)).toContain(data?.id);
    });
  });

  it('gives each Type the default reminders the spec asks for', () => {
    for (const [key, rules] of Object.entries(DEFAULT_REMINDERS)) {
      const type = types.find((candidate) => candidate.key === key);
      expect(
        type?.defaultReminderRules.map((rule) => [rule.keyDateField, rule.daysBefore]),
        key,
      ).toEqual(rules);
    }
  });

  it('starts a new record with its Type’s default reminders', async () => {
    const passport = await create('passport', { expiresOn: '2030-05-01' });
    const trial = await create('free_trial', { trialEndsOn: '2027-03-10' });

    expect(passport.data?.reminderRules).toEqual([{ keyDateField: 'expiresOn', daysBefore: 180 }]);
    expect(trial.data?.reminderRules).toEqual([{ keyDateField: 'trialEndsOn', daysBefore: 3 }]);
  });

  it('has no default reminder on a monthly subscription, and 30 days on a yearly one', async () => {
    const { data: created } = await create('subscription', { renewsOn: '2027-03-31' });
    const recur = (rule: string) =>
      me.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: created?.id ?? '' } },
        body: { recurrence: { rule, isAutoRenewing: true } },
      });

    const monthly = await recur('FREQ=MONTHLY');
    const yearly = await recur('FREQ=YEARLY');

    expect(monthly.data?.reminderRules).toEqual([]);
    expect(yearly.data?.reminderRules).toEqual([{ keyDateField: 'renewsOn', daysBefore: 30 }]);
  });

  it('shows a record in the other modules it is relevant to, once, never copied', async () => {
    const policy = await create('insurance_policy', { renewsOn: '2027-09-01' });

    expect(await listed('subscriptions')).toContain(policy.data?.id);
    expect(await listed('finance')).toContain(policy.data?.id);
    expect(policy.data?.homeModule).toBe('subscriptions');
  });

  it('never shows another workspace’s record in a module that shows its Type', async () => {
    const stranger = await signedInUser(omniva);
    const strangerWorkspace = (await currentSessionOf(stranger)).personalWorkspace.id;
    const theirs = await stranger.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: strangerWorkspace } },
      body: { typeKey: 'insurance_policy', title: 'Theirs', fields: {} },
    });

    expect(await listed('finance')).not.toContain(theirs.data?.id);
  });

  it('leaves a record out of a module it is not relevant to', async () => {
    const cost = await create('cost');

    expect(await listed('assets')).not.toContain(cost.data?.id);
  });

  it('puts an archived record in the archived list of every module that shows it', async () => {
    const policy = await create('insurance_policy');
    await me.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId, recordId: policy.data?.id ?? '' } },
    });

    expect(await listed('finance')).not.toContain(policy.data?.id);
    expect(await listed('finance', true)).toContain(policy.data?.id);
  });

  it('starts records of a building block with no lifecycle state without one', async () => {
    const cost = await create('cost');
    const person = await create('person');
    const booking = await create('booking');

    expect([cost, person, booking].map(({ data }) => data?.lifecycleState)).toEqual([
      null,
      null,
      null,
    ]);
  });

  it('has words for every Type and field, so no internal name reaches the screen (spec J6)', () => {
    for (const type of types) {
      const words = WORDING.types[type.key];
      expect(words, `the words for ${type.key}`).toBeDefined();
      expect(Object.keys(words?.fields ?? {}).sort(), `the fields of ${type.key}`).toEqual(
        type.fields.map(({ key }) => key).sort(),
      );
      const shown = [words?.name, words?.add, words?.new, ...Object.values(words?.fields ?? {})];
      for (const text of shown) expect(text, type.key).not.toMatch(/_|^[a-z]+[A-Z]/);
    }
  });

  it('never words a Type by its building block', () => {
    const blockNames = /(?<![a-z])(item|money record|obligation|measurement)(?![a-z])/i;
    for (const { name } of Object.values(WORDING.types)) expect(name).not.toMatch(blockNames);
  });
});
