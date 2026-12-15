import { randomUUID } from 'node:crypto';
import type { CurrentSession } from '@omniva/schemas';
import { expect } from 'vitest';
import { PNG_BYTES, scannedFile, uploadedFile } from '../support/files.js';
import { signedEmailEvent } from '../support/email-events.js';
import { signedInboundEmail } from '../support/inbound-email.js';
import { MailCatcher } from '../support/mail-catcher.js';
import type { OmnivaHarness } from '../support/omniva-harness.js';
import { csvBytes, importedSpreadsheet } from '../support/spreadsheets.js';
import { SoftwarePasskey } from '../support/software-passkey.js';
import { TEST_WEB_ORIGIN } from '../support/test-environment.js';
import { PASSWORD } from '../support/users.js';
import type { RawRequest, Visitor } from '../support/visitor.js';

/** The user whose data an intruder from another workspace tries to reach. */
export interface Victim {
  readonly user: Visitor;
  readonly session: CurrentSession;
}

/** How the intruder aims one endpoint at the victim's data. */
interface Target extends RawRequest {
  /** What of the victim's, beyond their ids and email address, must never reach the intruder. */
  readonly secrets?: readonly string[];
  /** Fails when the intruder's call changed anything of the victim's. */
  readonly expectUnharmed?: () => Promise<void>;
}

/**
 * Gives the victim whatever data the endpoint could reach, and says how to aim at it. The
 * harness lets a case move the clock and run the worker, as when the victim's data is a change
 * Omniva makes once a date has passed.
 */
type IsolationCase = (victim: Victim, omniva: OmnivaHarness) => Promise<Target>;

/** The length of the secret in a feed's link. */
const CALENDAR_FEED_TOKEN_LENGTH = 43;
/** How long the victim's export may take, and how often it is looked at meanwhile. */
const EXPORT_TIMEOUT_MS = 30_000;
const EXPORT_POLL_MS = 100;
const INTRUDERS_PASSWORD = 'an intruder chose this password';
/** A time zone few would choose, so finding it in a response gives the victim's settings away. */
const VICTIMS_TIME_ZONE = 'Pacific/Chatham';
/** A currency few would choose, so finding it in a response gives the victim's settings away. */
const VICTIMS_MAIN_CURRENCY = 'ISK';

/** The victim's workspace settings, made their own, and a check that they stay so. */
async function settingsOf({ user, session }: Victim) {
  const params = { workspaceId: session.personalWorkspace.id };
  const chosen = {
    timeZone: VICTIMS_TIME_ZONE,
    quietHours: { startsAt: '21:17', endsAt: '05:43' },
    mainCurrency: VICTIMS_MAIN_CURRENCY,
  };
  await user.api.PUT('/v1/workspaces/{workspaceId}/settings', {
    params: { path: params },
    body: chosen,
  });
  return {
    params,
    secrets: [VICTIMS_TIME_ZONE, '21:17', VICTIMS_MAIN_CURRENCY],
    expectUnharmed: async () => {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/settings', {
        params: { path: params },
      });
      expect(data).toEqual(chosen);
    },
  };
}

/** A cadence few would choose, so finding it in a response gives the victim's digest settings away. */
const VICTIMS_DIGEST_CADENCE = 'fortnightly';
const MONDAY = 1;
const DIGEST_MORNING_HOUR = 9;
const MILLISECONDS_PER_DAY = 86_400_000;

/** The victim's digest settings, made their own, and a check that they stay so. */
async function digestSettingsOf({ user, session }: Victim) {
  const params = { workspaceId: session.personalWorkspace.id };
  const chosen = {
    cadence: VICTIMS_DIGEST_CADENCE,
    suggestsConnections: false,
    saysWhenQuiet: false,
  } as const;
  await user.api.PUT('/v1/workspaces/{workspaceId}/digest/settings', {
    params: { path: params },
    body: chosen,
  });
  return {
    params,
    secrets: [VICTIMS_DIGEST_CADENCE],
    expectUnharmed: async () => {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/digest/settings', {
        params: { path: params },
      });
      expect(data).toEqual(chosen);
    },
  };
}

/** The victim has a digest naming one of their records, the way the worker sends it on a Monday. */
async function victimsDigest({ user, session }: Victim, omniva: OmnivaHarness) {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's car ${randomUUID()}`;
  const before = omniva.clock.now();
  const nextMonday = new Date(
    Math.floor(before.getTime() / MILLISECONDS_PER_DAY) * MILLISECONDS_PER_DAY,
  );
  do {
    nextMonday.setTime(nextMonday.getTime() + MILLISECONDS_PER_DAY);
  } while (nextMonday.getUTCDay() !== MONDAY);
  nextMonday.setUTCHours(DIGEST_MORNING_HOUR);
  const expiry = new Date(nextMonday.getTime() + 3 * MILLISECONDS_PER_DAY)
    .toISOString()
    .slice(0, 10);
  await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'vehicle', title, fields: { registrationExpiresOn: expiry } },
  });
  await omniva.recordChangesPassedOn();
  omniva.clock.setTo(nextMonday);
  await omniva.digestsChecked();
  omniva.clock.setTo(before);
  const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/digest', {
    params: { path: { workspaceId } },
  });
  expect(data?.digest?.comingUp.map((entry) => entry.recordTitle)).toEqual([title]);
  return { params: { workspaceId }, secrets: [title] };
}

/** The victim's email delivery stays as it was: no problem planted, none cleared. */
const deliveryUnharmed =
  ({ user }: Victim) =>
  async (): Promise<void> => {
    const { data } = await user.api.GET('/v1/email-delivery');
    expect(data?.problem).toBeNull();
  };

/** The victim's forwarding address and senders, which no one else may see or change. */
async function victimsForwarding({ user }: Victim) {
  const { data: before } = await user.api.GET('/v1/email-forwarding');
  const address = before?.forwardingAddress;
  if (!before || !address) throw new Error('The victim has no forwarding address');
  const [token] = address.split('@');
  return { before, address, secrets: [token ?? ''] };
}

/** The victim's forwarding address and senders are exactly as they were. */
const forwardingUnchanged =
  ({ user }: Victim, before: Awaited<ReturnType<typeof victimsForwarding>>['before']) =>
  async (): Promise<void> => {
    const { data } = await user.api.GET('/v1/email-forwarding');
    expect(data).toEqual(before);
  };

/** The victim has added a sender and not yet followed the link Omniva emailed to it. */
async function victimsPendingSender(victim: Victim, omniva: OmnivaHarness) {
  const address = `victims-work-${randomUUID()}@work.example.test`;
  await victim.user.api.POST('/v1/email-forwarding/senders', { body: { address } });
  const { text } = await omniva.mail.waitForMessageTo(address);
  const token = /\/verify-sender\?token=(\S+)/.exec(text)?.[1] ?? '';
  const { before, secrets } = await victimsForwarding(victim);
  const sender = before.senders.find((candidate) => candidate.address === address);
  return { before, secrets: [...secrets, address, token], token, senderId: sender?.id ?? '' };
}

/** The victim's session survived: they are still signed in as themselves. */
const stillSignedIn =
  ({ user, session }: Victim) =>
  async (): Promise<void> => {
    const { data } = await user.api.GET('/v1/session');
    expect(data?.user.id).toBe(session.user.id);
  };

/** What the victim's sign-in is protected by, unchanged by anyone else's call. */
const securityUnchanged =
  ({ user }: Victim, before: unknown) =>
  async (): Promise<void> => {
    const { data } = await user.api.GET('/v1/security');
    expect(data).toEqual(before);
  };

/** The victim still signs in with their own password and address. */
const passwordStillWorks = (victim: Victim, omniva: OmnivaHarness) => async (): Promise<void> => {
  await stillSignedIn(victim)();
  const { response } = await omniva.visitor().api.POST('/v1/auth/sign-in', {
    body: { email: victim.session.user.email, password: PASSWORD },
  });
  expect(response.status).toBe(204);
};

/** A passkey of the victim's, named so that only they know the name. */
async function victimsPasskey(victim: Victim) {
  const name = `Victim's laptop ${randomUUID()}`;
  const { data: options } = await victim.user.api.POST('/v1/security/passkeys/options', {
    body: { password: PASSWORD },
  });
  const { data: added } = await victim.user.api.POST('/v1/security/passkeys', {
    body: { response: new SoftwarePasskey(TEST_WEB_ORIGIN).register(options), name },
  });
  if (!added) throw new Error('The victim could not add a passkey');
  const { data: security } = await victim.user.api.GET('/v1/security');
  return { passkeyId: added.id, name, security };
}

/** The ids of the victim's Devices and Security log entries, which name nothing of anyone else's. */
async function victimsSecurityIds({ user }: Victim): Promise<readonly string[]> {
  const [{ data: devices }, { data: log }] = await Promise.all([
    user.api.GET('/v1/security/devices'),
    user.api.GET('/v1/security/log'),
  ]);
  return [...(devices ?? []), ...(log ?? [])].map(({ id }) => id);
}

/** A call about the caller's own sign-in, which must show and change nothing of the victim's. */
async function atOwnSecurity(victim: Victim, request: RawRequest = {}) {
  const { data: before } = await victim.user.api.GET('/v1/security');
  return {
    ...request,
    secrets: await victimsSecurityIds(victim),
    expectUnharmed: async () => {
      await stillSignedIn(victim)();
      await securityUnchanged(victim, before)();
    },
  };
}

interface VictimsVehicle {
  readonly params: { readonly workspaceId: string; readonly recordId: string };
  /** Its content, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the vehicle, or its history, is not exactly as the victim left it. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a vehicle whose title and fields only they know. */
async function vehicleOf({ user, session }: Victim): Promise<VictimsVehicle> {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's car ${randomUUID()}`;
  const registrationNumber = randomUUID();
  const tag = `vt-${randomUUID()}`;
  const customValue = randomUUID();
  const { data: vehicle } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: {
      typeKey: 'vehicle',
      title,
      fields: { registrationNumber },
      tags: [tag],
      customFields: [{ label: 'Parking space', value: customValue }],
    },
  });
  if (!vehicle) throw new Error('The victim’s vehicle was not created');
  const params = { workspaceId, recordId: vehicle.id };
  const historyBefore = await historyOf(user, params);

  return {
    params,
    secrets: [title, registrationNumber, tag, customValue],
    expectUnharmed: async () => {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: params },
      });
      expect(data).toEqual(vehicle);
      expect(await historyOf(user, params)).toEqual(historyBefore);
    },
  };
}

/** A car with a purchase and a loan costing it, whose titles and amounts only the victim knows. */
async function costlyCarOf({ user, session }: Victim) {
  const workspaceId = session.personalWorkspace.id;
  const unique = randomUUID();
  const titles = {
    car: `Victim's car ${unique}`,
    purchase: `Purchase ${unique}`,
    loan: `Loan ${unique}`,
  };
  const create = async (
    typeKey: string,
    title: string,
    fields: Record<string, string | number>,
  ) => {
    const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey,
        title,
        fields,
        ...(typeKey === 'loan' && { recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true } }),
      },
    });
    if (!data) throw new Error('The victim’s record was not created');
    return data.id;
  };
  const carId = await create('vehicle', titles.car, {});
  const purchase = await create('cost', titles.purchase, { amount: 7_654_321, currency: 'EUR' });
  const loanId = await create('loan', titles.loan, {
    monthlyPayment: 1_234_567,
    currency: 'EUR',
    nextPaymentOn: '2027-04-01',
  });
  for (const from of [purchase, loanId]) {
    await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
      params: { path: { workspaceId, recordId: from } },
      body: { toRecordId: carId, relationship: 'costs' },
    });
  }
  return {
    workspaceId,
    carId,
    loanId,
    secrets: [...Object.values(titles), '7654321', '1234567'],
  };
}

interface VictimsSubscription {
  readonly params: { readonly workspaceId: string; readonly recordId: string };
  /** Its content, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the subscription is no longer active, or a Task was made for it. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a subscription with a title, price and cancellation notes only they know. */
async function subscriptionOf({ user, session }: Victim): Promise<VictimsSubscription> {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's streaming ${randomUUID()}`;
  const howToCancel = `Cancel by phone ${randomUUID()}`;
  const { data: subscription } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: {
      typeKey: 'subscription',
      title,
      fields: { cost: 7_654_321, currency: 'EUR', renewsOn: '2027-04-01', howToCancel },
      recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
    },
  });
  if (!subscription) throw new Error('The victim’s subscription was not created');
  const params = { workspaceId, recordId: subscription.id };
  return {
    params,
    secrets: [title, howToCancel, '7654321'],
    expectUnharmed: async () => {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: params },
      });
      expect(data?.lifecycleState).toBe('active');
      const { data: tasks } = await user.api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId }, query: { module: 'productivity' } },
      });
      expect(tasks?.records.filter(({ typeKey }) => typeKey === 'task')).toEqual([]);
    },
  };
}

/** Aims an endpoint that names one record at the victim's subscription. */
const atVictimsSubscription: IsolationCase = async (victim) => {
  const { params, secrets, expectUnharmed } = await subscriptionOf(victim);
  return { params, secrets, expectUnharmed };
};

async function historyOf(user: Visitor, path: VictimsVehicle['params']): Promise<unknown> {
  const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/history', {
    params: { path },
  });
  return data;
}

interface VictimsFile {
  readonly params: { readonly workspaceId: string; readonly fileId: string };
  readonly recordId: string;
  /** Its name and its record's title, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the file, its record's files or its record's history are not as the victim left them. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a scanned file with a name only they know, attached to their vehicle. */
async function fileOf({ user, session }: Victim): Promise<VictimsFile> {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's car with papers ${randomUUID()}`;
  const name = `victim-papers-${randomUUID()}.png`;
  const { data: vehicle } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'vehicle', title, fields: {} },
  });
  if (!vehicle) throw new Error('The victim’s vehicle was not created');
  const { id: fileId } = await uploadedFile(user, workspaceId, {
    name,
    mediaType: 'image/png',
    bytes: PNG_BYTES,
    recordId: vehicle.id,
  });
  await scannedFile(user, workspaceId, fileId);
  const params = { workspaceId, fileId };
  const filesNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/files', {
        params: { path: { workspaceId, recordId: vehicle.id } },
      })
    ).data;
  const filesBefore = await filesNow();
  const historyParams = { workspaceId, recordId: vehicle.id };
  const historyBefore = await historyOf(user, historyParams);
  return {
    params,
    recordId: vehicle.id,
    secrets: [name, title],
    expectUnharmed: async () => {
      expect(await filesNow()).toEqual(filesBefore);
      expect(await historyOf(user, historyParams)).toEqual(historyBefore);
    },
  };
}

/** Aims an endpoint that names one file at the victim's file. */
const atVictimsFile =
  (body?: (file: VictimsFile) => unknown): IsolationCase =>
  async (victim) => {
    const file = await fileOf(victim);
    return {
      params: file.params,
      secrets: file.secrets,
      expectUnharmed: file.expectUnharmed,
      ...(body !== undefined && { body: body(file) }),
    };
  };

interface VictimsImport {
  readonly workspaceId: string;
  readonly importBatchId: string;
  /** The title of a record the import made, which no response to anyone else may contain. */
  readonly title: string;
  /** Fails when the victim's records, import or timeline are not exactly as they left them. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a spreadsheet import, whose record has a title only they know. */
async function importOf({ user, session }: Victim): Promise<VictimsImport> {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's imported car ${randomUUID()}`;
  const batch = await importedSpreadsheet(user, workspaceId, {
    typeKey: 'vehicle',
    format: 'csv',
    bytes: csvBytes([['Name'], [title]]),
    mapping: { title: 0, fields: {} },
  });
  const stateNow = async () => ({
    records: (
      await user.api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
      })
    ).data,
    timeline: (
      await user.api.GET('/v1/workspaces/{workspaceId}/activity', {
        params: { path: { workspaceId } },
      })
    ).data,
  });
  const before = await stateNow();
  return {
    workspaceId,
    importBatchId: batch.id,
    title,
    expectUnharmed: async () => {
      expect(await stateNow()).toEqual(before);
    },
  };
}

/** A day no one else's records hold, so finding it in a response gives the victim's away. */
const VICTIMS_RENEWAL = '2027-03-07';
const VICTIMS_ROLLED_RENEWAL = '2027-04-07';
/** Just after the victim's renewal has passed, when Omniva rolls it forward. */
const AFTER_VICTIMS_RENEWAL = new Date('2027-03-08T00:30:00Z');

/**
 * Gives the victim an auto-renewing subscription that Omniva has rolled forward once, with the
 * automatic change that made the roll, and a check that both stay as they are.
 */
async function rolledSubscriptionOf({ user, session }: Victim, omniva: OmnivaHarness) {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's subscription ${randomUUID()}`;
  const { data: subscription } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: {
      typeKey: 'stand_in_subscription',
      title,
      fields: { renewsOn: VICTIMS_RENEWAL },
      recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
    },
  });
  if (!subscription) throw new Error('The victim’s subscription was not created');
  await omniva.recordChangesPassedOn();
  const before = omniva.clock.now();
  omniva.clock.setTo(AFTER_VICTIMS_RENEWAL);
  await omniva.passedDatesChecked();
  await omniva.recordChangesPassedOn();
  omniva.clock.setTo(before);

  const params = { workspaceId, recordId: subscription.id };
  const recordNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: params },
      })
    ).data;
  const rolled = await recordNow();
  const { data: history } = await user.api.GET(
    '/v1/workspaces/{workspaceId}/records/{recordId}/history',
    { params: { path: params } },
  );
  const automaticChangeId = history?.entries.find(
    ({ action }) => action === 'rolled_forward',
  )?.automaticChangeId;
  if (rolled?.fields.renewsOn !== VICTIMS_ROLLED_RENEWAL || automaticChangeId == null) {
    throw new Error('The victim’s subscription was not rolled forward');
  }
  return {
    params,
    automaticChangeId,
    secrets: [title, VICTIMS_ROLLED_RENEWAL],
    expectUnharmed: async () => {
      expect(await recordNow()).toEqual(rolled);
      expect(await historyOf(user, params)).toEqual(history);
    },
  };
}

interface VictimsCustomType {
  readonly params: { readonly workspaceId: string };
  /** Its name and labels, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the workspace's Types are not exactly as the victim left them. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a custom Type whose name and field labels only they know. */
async function customTypeOf({ user, session }: Victim): Promise<VictimsCustomType> {
  const workspaceId = session.personalWorkspace.id;
  const name = `Victim's type ${randomUUID()}`;
  const label = `Victim's field ${randomUUID()}`;
  await user.api.POST('/v1/workspaces/{workspaceId}/types', {
    params: { path: { workspaceId } },
    body: { name, block: 'item', homeModule: 'general', fields: [{ label, kind: 'text' }] },
  });
  const typesNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/types', {
        params: { path: { workspaceId } },
      })
    ).data;
  const typesBefore = await typesNow();
  return {
    params: { workspaceId },
    secrets: [name, label],
    expectUnharmed: async () => {
      expect(await typesNow()).toEqual(typesBefore);
    },
  };
}

/** A vehicle whose registration falls on a day only the victim has, so the Overview shows it. */
async function vehicleOfWithDate({ user, session }: Victim) {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's dated car ${randomUUID()}`;
  await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'vehicle', title, fields: { registrationExpiresOn: '2027-06-17' } },
  });
  const overview = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/overview', {
        params: { path: { workspaceId } },
      })
    ).data;
  const before = await overview();
  return {
    params: { workspaceId },
    secrets: [title, '2027-06-17'],
    expectUnharmed: async () => {
      expect(await overview()).toEqual(before);
    },
  };
}

interface VictimsLink {
  readonly params: { readonly workspaceId: string; readonly recordId: string };
  readonly linkId: string;
  readonly policyId: string;
  /** The records' titles, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the victim's links are not exactly as they left them. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a car and a policy that covers it, with titles only they know. */
async function linkedCarOf({ user, session }: Victim): Promise<VictimsLink> {
  const workspaceId = session.personalWorkspace.id;
  const carTitle = `Victim's linked car ${randomUUID()}`;
  const policyTitle = `Victim's policy ${randomUUID()}`;
  const create = async (typeKey: string, title: string) => {
    const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields: {} },
    });
    if (!data) throw new Error(`The victim’s ${typeKey} was not created`);
    return data.id;
  };
  const carId = await create('vehicle', carTitle);
  const policyId = await create('insurance_policy', policyTitle);
  const { data: link } = await user.api.POST(
    '/v1/workspaces/{workspaceId}/records/{recordId}/links',
    {
      params: { path: { workspaceId, recordId: policyId } },
      body: { toRecordId: carId, relationship: 'covers' },
    },
  );
  if (!link) throw new Error('The victim’s link was not made');
  const linksNow = async () =>
    Promise.all(
      [carId, policyId].map(
        async (recordId) =>
          (
            await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
              params: { path: { workspaceId, recordId } },
            })
          ).data,
      ),
    );
  const linksBefore = await linksNow();
  return {
    params: { workspaceId, recordId: carId },
    linkId: link.id,
    policyId,
    secrets: [carTitle, policyTitle],
    expectUnharmed: async () => {
      expect(await linksNow()).toEqual(linksBefore);
    },
  };
}

interface VictimsDisposedCar {
  readonly params: {
    readonly workspaceId: string;
    readonly recordId: string;
    readonly obligationId: string;
  };
  /** Their titles, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the insurance the victim is still to be asked about was ended by anyone else. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a sold car, and the policy covering it that they have yet to say has ended. */
async function disposedCarOf({ user, session }: Victim): Promise<VictimsDisposedCar> {
  const workspaceId = session.personalWorkspace.id;
  const carTitle = `Victim's sold car ${randomUUID()}`;
  const policyTitle = `Victim's car policy ${randomUUID()}`;
  const create = async (typeKey: string, title: string) => {
    const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields: {} },
    });
    if (!data) throw new Error(`The victim’s ${typeKey} was not created`);
    return data.id;
  };
  const recordId = await create('vehicle', carTitle);
  const obligationId = await create('insurance_policy', policyTitle);
  await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
    params: { path: { workspaceId, recordId: obligationId } },
    body: { toRecordId: recordId, relationship: 'covers' },
  });
  await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/disposal', {
    params: { path: { workspaceId, recordId } },
    body: { how: 'sold', salePrice: { minorUnits: 7_654_321, currency: 'EUR' } },
  });
  return {
    params: { workspaceId, recordId, obligationId },
    secrets: [carTitle, policyTitle, '7654321'],
    expectUnharmed: async () => {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId, recordId: obligationId } },
      });
      expect(data?.lifecycleState).toBe('active');
    },
  };
}

interface VictimsTask {
  readonly params: { readonly workspaceId: string; readonly recordId: string };
  readonly secrets: readonly string[];
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a task, done or open, and a check that it is left as it was. */
async function taskOf(
  { user, session }: Victim,
  { isDone }: { isDone: boolean },
): Promise<VictimsTask> {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's task ${randomUUID()}`;
  const { data: task } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'task', title, fields: { dueOn: '2027-06-17' } },
  });
  if (!task) throw new Error('The victim’s task was not created');
  const params = { workspaceId, recordId: task.id };
  if (isDone) {
    await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/done', {
      params: { path: params },
    });
  }
  const recordNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: params },
      })
    ).data;
  const before = await recordNow();
  const historyBefore = await historyOf(user, params);
  return {
    params,
    secrets: [title, '2027-06-17'],
    expectUnharmed: async () => {
      expect(await recordNow()).toEqual(before);
      expect(await historyOf(user, params)).toEqual(historyBefore);
    },
  };
}

/** Aims an endpoint that names one record at the victim's task. */
const atVictimsTask =
  (options: { isDone: boolean }): IsolationCase =>
  async (victim) => {
    const { params, secrets, expectUnharmed } = await taskOf(victim, options);
    return { params, secrets, expectUnharmed };
  };

/** Aims an endpoint that names one record at the victim's vehicle. */
const atVictimsVehicle =
  (body?: unknown): IsolationCase =>
  async (victim) => {
    const { params, secrets, expectUnharmed } = await vehicleOf(victim);
    return { params, secrets, expectUnharmed, ...(body !== undefined && { body }) };
  };

interface VictimsCapture {
  readonly params: { readonly workspaceId: string; readonly captureId: string };
  readonly vehicleId: string;
  readonly fileId: string;
  /** Its text, file name and likely record's title, which no response to anyone else may contain. */
  readonly secrets: readonly string[];
  /** Fails when the victim's Inbox, or their records, are not as they left them. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a capture of secret text and a secretly named file, pointing at their car. */
async function captureOf({ user, session }: Victim): Promise<VictimsCapture> {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's likely car ${randomUUID()}`;
  const text = `Victim's secret note ${randomUUID()}`;
  const name = `victim-receipt-${randomUUID()}.png`;
  const { data: vehicle } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'vehicle', title, fields: {} },
  });
  if (!vehicle) throw new Error('The victim’s vehicle was not created');
  const { id: fileId } = await uploadedFile(user, workspaceId, {
    name,
    mediaType: 'image/png',
    bytes: PNG_BYTES,
  });
  // The scan finishes in the background; settle it so it cannot land between the snapshots.
  await scannedFile(user, workspaceId, fileId);
  const { data: capture } = await user.api.POST('/v1/workspaces/{workspaceId}/captures', {
    params: { path: { workspaceId } },
    body: { text, fileIds: [fileId], hintRecordId: vehicle.id, dateHint: '2027-05-23' },
  });
  if (!capture) throw new Error('The victim’s capture was not made');
  const stateNow = async () => ({
    inbox: (
      await user.api.GET('/v1/workspaces/{workspaceId}/captures', {
        params: { path: { workspaceId } },
      })
    ).data,
    records: (
      await user.api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
      })
    ).data,
  });
  const before = await stateNow();
  return {
    params: { workspaceId, captureId: capture.id },
    vehicleId: vehicle.id,
    fileId,
    secrets: [title, text, name],
    expectUnharmed: async () => {
      expect(await stateNow()).toEqual(before);
    },
  };
}

const SUGGESTION_TIMEOUT_MS = 20_000;
const SUGGESTION_POLL_MS = 100;

/** Gives the victim two Captures of one secret text, and waits for Omniva to flag the duplicate. */
async function duplicatedCaptureOf({ user, session }: Victim) {
  const workspaceId = session.personalWorkspace.id;
  const text = `Victim's twice-captured secret ${randomUUID()}`;
  for (let copy = 0; copy < 2; copy += 1) {
    await user.api.POST('/v1/workspaces/{workspaceId}/captures', {
      params: { path: { workspaceId } },
      body: { text },
    });
  }
  const inboxNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/captures', {
        params: { path: { workspaceId } },
      })
    ).data;
  const deadline = Date.now() + SUGGESTION_TIMEOUT_MS;
  for (;;) {
    const inbox = await inboxNow();
    const flagged = inbox?.captures.find(({ suggestions }) => suggestions.length > 0);
    const suggestion = flagged?.suggestions[0];
    if (flagged && suggestion) {
      return {
        params: { workspaceId, captureId: flagged.id, suggestionId: suggestion.id },
        secrets: [text],
        expectUnharmed: async () => {
          expect(await inboxNow()).toEqual(inbox);
        },
      };
    }
    if (Date.now() > deadline) throw new Error('The victim’s duplicate was not flagged in time');
    await new Promise((resolve) => setTimeout(resolve, SUGGESTION_POLL_MS));
  }
}

interface VictimsSearchables {
  readonly workspaceId: string;
  /** A word only the victim's record, Capture and smart view hold. */
  readonly word: string;
  readonly viewId: string;
  readonly secrets: readonly string[];
  /** Fails when the victim's smart views are not exactly as they left them. */
  readonly expectUnharmed: () => Promise<void>;
}

/** Gives the victim a record, a Capture and a smart view that all hold one word only they know. */
async function searchablesOf({ user, session }: Victim): Promise<VictimsSearchables> {
  const workspaceId = session.personalWorkspace.id;
  const word = `victimword${randomUUID().replaceAll('-', '')}`;
  await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'vehicle', title: `Victim car ${word}`, fields: {} },
  });
  await user.api.POST('/v1/workspaces/{workspaceId}/captures', {
    params: { path: { workspaceId } },
    body: { text: `Victim note ${word}` },
  });
  const { data: view } = await user.api.POST('/v1/workspaces/{workspaceId}/smart-views', {
    params: { path: { workspaceId } },
    body: { name: `Victim lookup ${word}`, query: { q: word } },
  });
  if (!view) throw new Error('The victim’s smart view was not saved');
  const viewsNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/smart-views', {
        params: { path: { workspaceId } },
      })
    ).data;
  const before = await viewsNow();
  return {
    workspaceId,
    word,
    viewId: view.id,
    secrets: [word],
    expectUnharmed: async () => {
      expect(await viewsNow()).toEqual(before);
    },
  };
}

/** A word few would choose, so finding it in a response gives the victim's records away. */
async function victimsCarTitle({ user, session }: Victim): Promise<string> {
  const title = `Victim's feed car ${randomUUID()}`;
  await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId: session.personalWorkspace.id } },
    body: { typeKey: 'vehicle', title, fields: { registrationExpiresOn: '2027-03-10' } },
  });
  return title;
}

/** The victim's calendar feed, on with full titles, and a check that it stays so. */
async function victimsCalendarFeed(victim: Victim) {
  const { user, session } = victim;
  const params = { workspaceId: session.personalWorkspace.id };
  const title = await victimsCarTitle(victim);
  const { data: before } = await user.api.PUT('/v1/workspaces/{workspaceId}/calendar-feed', {
    params: { path: params },
    body: { isOn: true, titles: 'full' },
  });
  const secret = new URL(before?.url ?? '').pathname.split('/').pop() ?? '';
  return {
    params,
    secrets: [title, secret],
    expectUnharmed: async () => {
      const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/calendar-feed', {
        params: { path: params },
      });
      expect(data).toEqual(before);
    },
  };
}

/** The victim's full export, once the worker has made it. */
async function victimsExport({ user, session }: Victim) {
  const workspaceId = session.personalWorkspace.id;
  const title = `Victim's exported car ${randomUUID()}`;
  await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId } },
    body: { typeKey: 'vehicle', title, fields: {} },
  });
  const requested = await user.raw('POST', '/v1/workspaces/{workspaceId}/exports', {
    params: { workspaceId },
    body: { password: PASSWORD },
  });
  const { id: exportId } = (await requested.json()) as { id: string };
  const params = { workspaceId, exportId };
  const deadline = Date.now() + EXPORT_TIMEOUT_MS;
  for (;;) {
    const { data } = await user.api.GET('/v1/workspaces/{workspaceId}/exports/{exportId}', {
      params: { path: params },
    });
    if (data?.status === 'ready') break;
    if (Date.now() > deadline) throw new Error('The victim’s export was not made in time');
    await new Promise((resolve) => setTimeout(resolve, EXPORT_POLL_MS));
  }
  const exportsNow = async () =>
    (
      await user.api.GET('/v1/workspaces/{workspaceId}/exports', {
        params: { path: { workspaceId } },
      })
    ).data;
  const before = await exportsNow();
  return {
    params,
    secrets: [title],
    expectUnharmed: async () => {
      expect(await exportsNow()).toEqual(before);
    },
  };
}

/**
 * The isolation test of every API endpoint, by operationId (ADR 0018). The isolation suite
 * fails while any endpoint lacks one, so a new endpoint cannot ship without it. Each case
 * aims the endpoint at the victim's data as precisely as an intruder could.
 */
export const ISOLATION_CASES: Readonly<Record<string, IsolationCase>> = {
  getHealth: () => Promise.resolve({}),

  // Signing up with the victim's address must neither reveal them nor touch their account.
  signUp: (victim) =>
    Promise.resolve({
      body: { email: victim.session.user.email, password: INTRUDERS_PASSWORD },
      expectUnharmed: stillSignedIn(victim),
    }),

  verifyEmail: (victim) =>
    Promise.resolve({ body: { token: randomUUID() }, expectUnharmed: stillSignedIn(victim) }),

  // Asking for a fresh link to the victim's address must neither reveal the account nor touch it.
  resendEmailVerification: (victim) =>
    Promise.resolve({
      body: { email: victim.session.user.email },
      expectUnharmed: stillSignedIn(victim),
    }),

  signIn: (victim) =>
    Promise.resolve({
      body: { email: victim.session.user.email, password: INTRUDERS_PASSWORD },
      expectUnharmed: stillSignedIn(victim),
    }),

  // Signing out ends only the caller's own session.
  signOut: (victim) => Promise.resolve({ expectUnharmed: stillSignedIn(victim) }),

  getCurrentSession: () => Promise.resolve({}),

  // User deletion deletes only the caller, with their own password: the victim, their sign-in
  // and their records stay.
  deleteUser: async (victim, omniva) => {
    const { params, secrets, expectUnharmed } = await vehicleOf(victim);
    return {
      body: { password: PASSWORD },
      secrets: [...secrets, params.recordId],
      expectUnharmed: async () => {
        await passwordStillWorks(victim, omniva)();
        await expectUnharmed();
      },
    };
  },

  // Signing in, and getting back in, never reaches the victim's account without their secrets.
  completeSignInWithSecondFactor: (victim) =>
    Promise.resolve({
      body: { method: 'recovery-code', code: 'a guessed code' },
      expectUnharmed: stillSignedIn(victim),
    }),
  getPasskeySignInOptions: () => Promise.resolve({}),
  signInWithPasskey: async (victim) => {
    await victimsPasskey(victim);
    const forged = new SoftwarePasskey(TEST_WEB_ORIGIN).signIn({ challenge: randomUUID() });
    return { body: { response: forged }, expectUnharmed: stillSignedIn(victim) };
  },
  requestPasswordReset: (victim, omniva) =>
    Promise.resolve({
      body: { email: victim.session.user.email },
      expectUnharmed: passwordStillWorks(victim, omniva),
    }),
  resetPassword: (victim, omniva) =>
    Promise.resolve({
      body: { token: randomUUID(), password: INTRUDERS_PASSWORD },
      expectUnharmed: passwordStillWorks(victim, omniva),
    }),
  requestSecondFactorReset: (victim) => atOwnSecurity(victim),
  confirmSecondFactorReset: (victim) => atOwnSecurity(victim, { body: { token: randomUUID() } }),
  cancelSecondFactorResetByLink: (victim) =>
    atOwnSecurity(victim, { body: { token: randomUUID() } }),

  // The account endpoints act on the caller's own sign-in only.
  getSecurityOverview: async (victim) => {
    const { name } = await victimsPasskey(victim);
    const target = await atOwnSecurity(victim);
    return { ...target, secrets: [...target.secrets, name] };
  },
  getSecurityLog: (victim) => atOwnSecurity(victim),
  listDevices: (victim) => atOwnSecurity(victim),
  signOutDevice: async (victim) => {
    const { data: devices } = await victim.user.api.GET('/v1/security/devices');
    return atOwnSecurity(victim, { params: { deviceId: devices?.[0]?.id ?? '' } });
  },
  signOutOtherDevices: (victim) => atOwnSecurity(victim),
  changePassword: async (victim, omniva) => ({
    ...(await atOwnSecurity(victim)),
    body: { password: PASSWORD, newPassword: INTRUDERS_PASSWORD },
    expectUnharmed: passwordStillWorks(victim, omniva),
  }),
  // Taking the victim's address must neither reveal that it is in use nor move it.
  changeEmail: async (victim, omniva) => ({
    ...(await atOwnSecurity(victim)),
    body: { password: PASSWORD, newEmail: victim.session.user.email },
    expectUnharmed: passwordStillWorks(victim, omniva),
  }),
  cancelSecondFactorReset: (victim) => atOwnSecurity(victim),
  setUpTwoFactor: (victim) => atOwnSecurity(victim, { body: { password: PASSWORD } }),
  confirmTwoFactor: (victim) => atOwnSecurity(victim, { body: { code: '000000' } }),
  renewRecoveryCodes: (victim) => atOwnSecurity(victim, { body: { password: PASSWORD } }),
  turnOffTwoFactor: (victim) => atOwnSecurity(victim, { body: { password: PASSWORD } }),
  getPasskeyRegistrationOptions: (victim) =>
    atOwnSecurity(victim, { body: { password: PASSWORD } }),
  addPasskey: (victim) =>
    atOwnSecurity(victim, {
      body: { response: new SoftwarePasskey(TEST_WEB_ORIGIN).register({ challenge: 'x' }) },
    }),
  removePasskey: async (victim) => {
    const { passkeyId, name, security } = await victimsPasskey(victim);
    const target = await atOwnSecurity(victim, {
      params: { passkeyId },
      body: { password: PASSWORD },
    });
    return {
      ...target,
      secrets: [...target.secrets, name],
      expectUnharmed: securityUnchanged(victim, security),
    };
  },

  getWorkspace: ({ session }) =>
    Promise.resolve({ params: { workspaceId: session.personalWorkspace.id } }),

  // The victim's own Types, with their names and field labels, stay theirs.
  listTypes: customTypeOf,

  // Making a Type in the victim's workspace must fail and leave their Types as they were.
  createCustomType: async (victim) => ({
    ...(await customTypeOf(victim)),
    body: { name: 'Planted', block: 'note', homeModule: 'general', fields: [] },
  }),

  // Planting a record in the victim's workspace must fail and leave their records as they were.
  createRecord: async (victim) => {
    const { params, secrets, expectUnharmed } = await vehicleOf(victim);
    const listAssets = async () =>
      (
        await victim.user.api.GET('/v1/workspaces/{workspaceId}/records', {
          params: { path: { workspaceId: params.workspaceId }, query: { module: 'assets' } },
        })
      ).data;
    const assetsBefore = await listAssets();
    return {
      params,
      secrets,
      body: { typeKey: 'vehicle', title: 'Planted', fields: {} },
      expectUnharmed: async () => {
        await expectUnharmed();
        expect(await listAssets()).toEqual(assetsBefore);
      },
    };
  },

  listRecords: async (victim) => {
    const { params, secrets } = await vehicleOf(victim);
    return { params, secrets, query: { module: 'assets' } };
  },

  // The victim's Key dates, and the titles of the records they belong to, stay theirs.
  getKeyDateAttention: async (victim) => {
    const workspaceId = victim.session.personalWorkspace.id;
    const title = `Victim's dated car ${randomUUID()}`;
    await victim.user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'vehicle', title, fields: { inspectionDueOn: 'missing' } },
    });
    return { params: { workspaceId }, secrets: [title] };
  },

  // Handling the victim's reminder must fail and leave it on their attention list.
  setReminderStatus: async ({ user, session }) => {
    const workspaceId = session.personalWorkspace.id;
    const title = `Victim's reminded car ${randomUUID()}`;
    const date = '2027-03-20';
    const { data: vehicle } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'vehicle', title, fields: { registrationExpiresOn: date } },
    });
    if (!vehicle) throw new Error('The victim’s vehicle was not created');
    const attention = async () =>
      (
        await user.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
          params: { path: { workspaceId } },
        })
      ).data;
    const attentionBefore = await attention();
    return {
      params: { workspaceId, recordId: vehicle.id, fieldKey: 'registrationExpiresOn' },
      secrets: [title],
      body: { date, status: 'handled' },
      expectUnharmed: async () => {
        expect(await attention()).toEqual(attentionBefore);
      },
    };
  },

  // The victim's Overview and calendar carry their records' titles and dates.
  getOverview: async (victim) => {
    const { params, secrets, expectUnharmed } = await vehicleOfWithDate(victim);
    return { params: { workspaceId: params.workspaceId }, secrets, expectUnharmed };
  },

  getCalendar: async (victim) => {
    const { params, secrets, expectUnharmed } = await vehicleOfWithDate(victim);
    return {
      params: { workspaceId: params.workspaceId },
      query: { from: '2027-01-01', to: '2027-12-31' },
      secrets,
      expectUnharmed,
    };
  },

  // Arranging the intruder's own cards must never touch the victim's arrangement.
  setAreaCards: async (victim) => {
    const { user, session } = victim;
    const params = { workspaceId: session.personalWorkspace.id };
    const arranged = { areas: [{ module: 'finance' as const, isHidden: true }] };
    await user.api.PUT('/v1/workspaces/{workspaceId}/overview/area-cards', {
      params: { path: params },
      body: arranged,
    });
    return {
      params,
      body: { areas: [{ module: 'assets', isHidden: false }] },
      expectUnharmed: async () => {
        const { data } = await user.api.PUT('/v1/workspaces/{workspaceId}/overview/area-cards', {
          params: { path: params },
          body: arranged,
        });
        expect(data).toEqual(arranged);
      },
    };
  },

  getWorkspaceSettings: settingsOf,

  // The digest is the victim's own: its settings, and the records it names.
  getDigestSettings: digestSettingsOf,
  updateDigestSettings: async (victim) => ({
    ...(await digestSettingsOf(victim)),
    body: { cadence: 'monthly', suggestsConnections: true, saysWhenQuiet: true },
  }),
  getLatestDigest: victimsDigest,

  // Changing the victim's time zone or quiet hours must fail and leave them as they chose.
  updateWorkspaceSettings: async (victim) => ({
    ...(await settingsOf(victim)),
    body: { timeZone: 'Asia/Tokyo', quietHours: null },
  }),

  // A user's email delivery is their own; the intruder can only ever see their own.
  getEmailDelivery: (victim) => Promise.resolve({ expectUnharmed: deliveryUnharmed(victim) }),

  // A page view is a count of a public page, of no one: there is nothing of the victim's to reach.
  countPageView: () => Promise.resolve({ body: { page: 'home' } }),

  reportProductEvent: (victim, omniva) =>
    Promise.resolve({
      body: { name: 'first-session-started' },
      // A reported Product event is noted for the caller alone, never for the victim.
      expectUnharmed: async () => {
        const ofVictim = (await omniva.measuredEvents()).filter(
          ({ userId, name }) =>
            userId === victim.session.user.id && name.startsWith('first-session'),
        );
        expect(ofVictim).toEqual([]);
      },
    }),

  // A test notification goes only to the caller's own address, never to the victim's.
  sendTestNotification: (victim) =>
    Promise.resolve({
      expectUnharmed: async () => {
        const toVictim = await new MailCatcher().messagesTo(victim.session.user.email);
        expect(toVictim.filter(({ subject }) => subject.startsWith('Test notification'))).toEqual(
          [],
        );
      },
    }),

  // An email event forged without the provider's key must not mark the victim's address bad.
  receiveEmailEvent: (victim) =>
    Promise.resolve({
      body: signedEmailEvent(
        { event: 'failed', severity: 'permanent', recipient: victim.session.user.email },
        { key: 'an intruder does not have the provider’s key' },
      ),
      expectUnharmed: deliveryUnharmed(victim),
    }),

  // A user's forwarding address and senders are their own; the intruder only ever sees theirs.
  getEmailForwarding: async (victim) => {
    const { before, secrets } = await victimsForwarding(victim);
    return { secrets, expectUnharmed: forwardingUnchanged(victim, before) };
  },

  // Changing the address changes the caller's own, never the victim's.
  changeForwardingAddress: async (victim) => {
    const { before, secrets } = await victimsForwarding(victim);
    return { secrets, expectUnharmed: forwardingUnchanged(victim, before) };
  },

  // A sender the intruder adds lands in the intruder's own list and nowhere in the victim's.
  addForwardingSender: async (victim) => {
    const { before, secrets } = await victimsForwarding(victim);
    return {
      body: { address: `intruder-work-${randomUUID()}@work.example.test` },
      secrets,
      expectUnharmed: forwardingUnchanged(victim, before),
    };
  },

  // A verification link sent to the victim's sender must not verify anything for the intruder,
  // and the victim's sender stays waiting for its owner to follow it.
  verifyForwardingSender: async (victim, omniva) => {
    const { before, secrets, token } = await victimsPendingSender(victim, omniva);
    return { body: { token }, secrets, expectUnharmed: forwardingUnchanged(victim, before) };
  },

  // Removing the victim's sender by its id must fail and leave it in place.
  removeForwardingSender: async (victim, omniva) => {
    const { before, secrets, senderId } = await victimsPendingSender(victim, omniva);
    return {
      params: { senderId },
      secrets,
      expectUnharmed: forwardingUnchanged(victim, before),
    };
  },

  // An email forged without the provider's key, from the victim's own address and to the
  // victim's forwarding address, must not reach the victim's Inbox.
  receiveInboundEmail: async (victim) => {
    const { before, secrets, address } = await victimsForwarding(victim);
    const forged = signedInboundEmail(
      { to: address, from: victim.session.user.email, subject: 'Planted by an intruder' },
      { key: 'an intruder does not have the provider’s key' },
    );
    return {
      body: forged.fields,
      secrets,
      expectUnharmed: async () => {
        await forwardingUnchanged(victim, before)();
        const { data } = await victim.user.api.GET('/v1/workspaces/{workspaceId}/captures', {
          params: { path: { workspaceId: victim.session.personalWorkspace.id } },
        });
        expect(data?.captures).toEqual([]);
      },
    };
  },

  // The days the victim's dates fall on stay theirs.
  listRecordOccurrences: async (victim, omniva) => {
    const { params, secrets, expectUnharmed } = await rolledSubscriptionOf(victim, omniva);
    return { params, secrets, expectUnharmed };
  },

  // Undoing Omniva's change to the victim's record must fail and leave it as Omniva left it.
  undoAutomaticChange: async (victim, omniva) => {
    const { params, automaticChangeId, secrets, expectUnharmed } = await rolledSubscriptionOf(
      victim,
      omniva,
    );
    return {
      params: { workspaceId: params.workspaceId, automaticChangeId },
      secrets,
      expectUnharmed,
    };
  },

  // The victim's links name their records' titles, which stay theirs.
  listRecordLinks: async (victim) => {
    const { params, secrets, expectUnharmed } = await linkedCarOf(victim);
    return { params, secrets, expectUnharmed };
  },

  // Linking the victim's records from outside their workspace must fail and add nothing.
  createRecordLink: async (victim) => {
    const { params, policyId, secrets, expectUnharmed } = await linkedCarOf(victim);
    return {
      params,
      secrets,
      body: { toRecordId: policyId, relationship: 'related_to' },
      expectUnharmed,
    };
  },

  // Removing the victim's link must fail and leave it on both of their records.
  removeRecordLink: async (victim) => {
    const { params, linkId, secrets, expectUnharmed } = await linkedCarOf(victim);
    return { params: { ...params, linkId }, secrets, expectUnharmed };
  },

  // The victim's records are never offered as a suggestion to someone else's new record.
  listConnectionSuggestions: async (victim) => {
    const { params, secrets, expectUnharmed } = await linkedCarOf(victim);
    return {
      params: { workspaceId: params.workspaceId },
      query: { typeKey: 'insurance_policy' },
      secrets,
      expectUnharmed,
    };
  },

  // The victim's file, and the name it was uploaded under, stay theirs.
  getFile: atVictimsFile(),
  getFileDownloadLink: atVictimsFile(),
  getFilePreviewLink: atVictimsFile(),
  // Aimed with the victim's own valid link, so only the gate can refuse it.
  getFileContent: async (victim) => {
    const file = await fileOf(victim);
    const { data: link } = await victim.user.api.GET(
      '/v1/workspaces/{workspaceId}/files/{fileId}/download-link',
      { params: { path: file.params } },
    );
    const query = Object.fromEntries(new URL(link?.url ?? '').searchParams);
    return {
      params: file.params,
      query,
      secrets: file.secrets,
      expectUnharmed: file.expectUnharmed,
    };
  },
  attachFile: atVictimsFile(({ recordId }) => ({ recordId })),
  listRecordFiles: async (victim) => {
    const { params, recordId, secrets, expectUnharmed } = await fileOf(victim);
    return { params: { workspaceId: params.workspaceId, recordId }, secrets, expectUnharmed };
  },

  // Planting a file in the victim's workspace, or on their record, must fail and store nothing.
  uploadFile: async (victim) => {
    const { params, recordId, secrets, expectUnharmed } = await fileOf(victim);
    return {
      params: { workspaceId: params.workspaceId },
      query: { name: 'planted.png', mediaType: 'image/png', recordId },
      bytes: PNG_BYTES,
      secrets,
      expectUnharmed,
    };
  },

  // The victim's Inbox, its text, files and likely records stay theirs.
  getInbox: async (victim) => {
    const { params, secrets, expectUnharmed } = await captureOf(victim);
    return { params: { workspaceId: params.workspaceId }, secrets, expectUnharmed };
  },
  getCapture: async (victim) => {
    const { params, secrets, expectUnharmed } = await captureOf(victim);
    return { params, secrets, expectUnharmed };
  },

  // Capturing into the victim's workspace, or capturing their file or record as one's own, must
  // fail and add nothing to their Inbox.
  createCapture: async (victim) => {
    const { params, vehicleId, fileId, secrets, expectUnharmed } = await captureOf(victim);
    return {
      params: { workspaceId: params.workspaceId },
      body: { text: 'Planted by an intruder', fileIds: [fileId], hintRecordId: vehicleId },
      secrets,
      expectUnharmed,
    };
  },

  // Sorting the victim's capture must fail and leave it in their Inbox, with no record made.
  sortCapture: async (victim) => {
    const { params, secrets, expectUnharmed } = await captureOf(victim);
    return {
      params,
      body: { typeKey: 'vehicle', title: 'Sorted by an intruder', fields: {} },
      secrets,
      expectUnharmed,
    };
  },

  // Confirming the victim's suggestion must fail and merge nothing of theirs.
  confirmCaptureSuggestion: duplicatedCaptureOf,

  // Dismissing the victim's suggestion must fail and leave it for them to answer.
  dismissCaptureSuggestion: duplicatedCaptureOf,

  // What the victim's loan projects, and what their car costs, stay theirs.
  getProjectedMoney: async (victim) => {
    const { loanId, workspaceId, secrets } = await costlyCarOf(victim);
    return { params: { workspaceId, recordId: loanId }, secrets };
  },
  getCostOfOwnership: async (victim) => {
    const { carId, workspaceId, secrets } = await costlyCarOf(victim);
    return { params: { workspaceId, recordId: carId }, secrets };
  },

  // What covers the victim's things, and the titles of their policies and property, stay theirs.
  getCoverage: async ({ user, session }) => {
    const workspaceId = session.personalWorkspace.id;
    const unique = randomUUID();
    const create = async (typeKey: string, title: string) => {
      const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
        body: { typeKey, title, fields: {} },
      });
      if (!data) throw new Error('The victim’s record was not created');
      return data.id;
    };
    const titles = {
      flat: `Victim's flat ${unique}`,
      policy: `Victim's policy ${unique}`,
      washer: `Victim's washer ${unique}`,
    };
    const flat = await create('property', titles.flat);
    const policy = await create('insurance_policy', titles.policy);
    const washer = await create('appliance', titles.washer);
    for (const [fromId, toId, relationship] of [
      [policy, flat, 'covers'],
      [washer, flat, 'located_at'],
    ] as const) {
      await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId: fromId } },
        body: { toRecordId: toId, relationship },
      });
    }
    return { params: { workspaceId, recordId: washer }, secrets: Object.values(titles) };
  },

  // The victim's trip, its travellers' names, passports and policies, and the destination stay theirs.
  getTripChecks: async ({ user, session }) => {
    const workspaceId = session.personalWorkspace.id;
    const unique = randomUUID();
    const titles = {
      traveller: `Victim traveller ${unique}`,
      passport: `Victim passport ${unique}`,
      policy: `Victim policy ${unique}`,
    };
    const destination = `Victim destination ${unique}`;
    const create = async (
      typeKey: string,
      title: string,
      fields: Record<string, string | number> = {},
    ) => {
      const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId } },
        body: { typeKey, title, fields },
      });
      if (!data) throw new Error('The victim’s record was not created');
      return data.id;
    };
    const trip = await create('trip', `Victim trip ${unique}`, {
      destination,
      startsOn: '2027-03-10',
      endsOn: '2027-03-17',
    });
    const traveller = await create('person', titles.traveller);
    const passport = await create('passport', titles.passport, { expiresOn: '2030-01-01' });
    const policy = await create('insurance_policy', titles.policy, {
      startedOn: '2027-01-01',
      renewsOn: '2028-01-01',
    });
    for (const [fromId, toId, relationship] of [
      [trip, traveller, 'involves'],
      [passport, traveller, 'involves'],
      [policy, traveller, 'covers'],
    ] as const) {
      await user.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/links', {
        params: { path: { workspaceId, recordId: fromId } },
        body: { toRecordId: toId, relationship },
      });
    }
    return {
      params: { workspaceId, recordId: trip },
      secrets: [...Object.values(titles), destination],
    };
  },

  // What the victim is committed to, what it costs and how to cancel it stay theirs, and no one
  // else can start, confirm or withdraw a cancellation or add subscriptions to their workspace.
  getRecurring: async (victim) => {
    const { params, secrets } = await subscriptionOf(victim);
    return { params: { workspaceId: params.workspaceId }, secrets };
  },
  getSubscriptionChecklist: (victim) =>
    Promise.resolve({ params: { workspaceId: victim.session.personalWorkspace.id } }),
  addSubscriptionsFromChecklist: (victim) => {
    const workspaceId = victim.session.personalWorkspace.id;
    return Promise.resolve({
      params: { workspaceId },
      body: { services: [{ categoryKey: 'streaming', name: 'Netflix' }] },
      expectUnharmed: async () => {
        const { data } = await victim.user.api.GET('/v1/workspaces/{workspaceId}/recurring', {
          params: { path: { workspaceId } },
        });
        expect(data?.items).toEqual([]);
      },
    });
  },
  getPriceHistory: atVictimsSubscription,
  startCancellation: atVictimsSubscription,
  confirmCancellation: atVictimsSubscription,
  withdrawCancellation: atVictimsSubscription,

  // An item's warranty, upkeep, claims and disposal stay its owner's: no one else can read them,
  // log work on the item, track a claim for it, dispose of it or say its policy has ended.
  getWarrantyStatus: atVictimsVehicle(),
  logMaintenance: atVictimsVehicle({
    title: 'Planted repair',
    kind: 'repair',
    doneOn: '2027-01-01',
    cost: { minorUnits: 100, currency: 'EUR' },
  }),
  trackClaim: atVictimsVehicle({ title: 'Planted claim', followUpOn: '2027-04-01' }),
  disposeOfItem: atVictimsVehicle({ how: 'sold' }),
  getDisposal: atVictimsVehicle(),
  confirmObligationEnded: disposedCarOf,

  // The victim's documents, smart views and packs of files stay theirs.
  listDocuments: async (victim) => {
    const workspaceId = victim.session.personalWorkspace.id;
    const title = `Victim's passport ${randomUUID()}`;
    await victim.user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'passport', title, fields: {} },
    });
    return { params: { workspaceId }, query: { view: 'without_link' }, secrets: [title] };
  },
  downloadRecordDocumentPack: async (victim) => {
    const { params, recordId, secrets, expectUnharmed } = await fileOf(victim);
    return { params: { workspaceId: params.workspaceId, recordId }, secrets, expectUnharmed };
  },

  // The victim's Activity Timeline names their records, which no one else may see.
  getActivityTimeline: async (victim) => {
    const { params, secrets } = await vehicleOf(victim);
    return { params: { workspaceId: params.workspaceId }, secrets };
  },

  // Previewing a file in the victim's workspace must fail, and show nothing of theirs.
  previewSpreadsheetImport: async (victim) => {
    const { workspaceId, title, expectUnharmed } = await importOf(victim);
    return {
      params: { workspaceId },
      query: { typeKey: 'vehicle', format: 'csv' },
      bytes: csvBytes([['Name'], ['Planted car']]),
      secrets: [title],
      expectUnharmed,
    };
  },

  // Importing into the victim's workspace must fail and plant no record.
  importSpreadsheet: async (victim) => {
    const { workspaceId, title, expectUnharmed } = await importOf(victim);
    return {
      params: { workspaceId },
      query: {
        typeKey: 'vehicle',
        format: 'csv',
        mapping: JSON.stringify({ title: 0, fields: {} }),
        idempotencyKey: randomUUID(),
      },
      bytes: csvBytes([['Name'], ['Planted car']]),
      secrets: [title],
      expectUnharmed,
    };
  },

  // Undoing the victim's import must fail and leave their records where they are.
  undoSpreadsheetImport: async (victim) => {
    const { workspaceId, importBatchId, title, expectUnharmed } = await importOf(victim);
    return { params: { workspaceId, importBatchId }, secrets: [title], expectUnharmed };
  },

  getRecord: atVictimsVehicle(),
  getRecordHistory: atVictimsVehicle(),
  updateRecord: atVictimsVehicle({ title: 'Renamed by an intruder' }),
  archiveRecord: atVictimsVehicle(),
  unarchiveRecord: atVictimsVehicle(),
  // Deleting the victim's record, its links seen or not, must fail and leave it as it was.
  deleteRecord: atVictimsVehicle({ shownLinkIds: [] }),

  // What the victim holds, searched by a word only they know, is never found by anyone else.
  search: async (victim) => {
    const { workspaceId, word, secrets } = await searchablesOf(victim);
    return { params: { workspaceId }, query: { q: word }, secrets };
  },

  // The victim's saved searches stay theirs: not listed, not added to, not deleted.
  listSmartViews: async (victim) => {
    const { workspaceId, secrets } = await searchablesOf(victim);
    return { params: { workspaceId }, secrets };
  },
  saveSmartView: async (victim) => {
    const { workspaceId, secrets, expectUnharmed } = await searchablesOf(victim);
    return {
      params: { workspaceId },
      body: { name: 'Planted by an intruder', query: { q: 'planted' } },
      secrets,
      expectUnharmed,
    };
  },
  deleteSmartView: async (victim) => {
    const { workspaceId, viewId, secrets, expectUnharmed } = await searchablesOf(victim);
    return { params: { workspaceId, viewId }, secrets, expectUnharmed };
  },

  // The victim's secret link, and the dates it shows, stay theirs: not read, not turned off or
  // replaced.
  getCalendarFeed: async (victim) => victimsCalendarFeed(victim),
  updateCalendarFeed: async (victim) => ({
    ...(await victimsCalendarFeed(victim)),
    body: { isOn: false, titles: 'minimal' },
  }),
  replaceCalendarFeedLink: async (victim) => victimsCalendarFeed(victim),
  // A link no one made opens nothing, and nothing of the victim's is in the answer.
  readCalendarFeed: async (victim) => {
    const { secrets } = await victimsCalendarFeed(victim);
    return { params: { token: 'a'.repeat(CALENDAR_FEED_TOKEN_LENGTH) }, secrets };
  },

  // The victim's exports stay theirs: not asked for in their name, listed, read or downloaded.
  requestFullExport: async (victim) => {
    const { params, secrets } = await victimsExport(victim);
    const { workspaceId } = params;
    return {
      params: { workspaceId },
      body: { password: PASSWORD },
      secrets,
      expectUnharmed: async () => {
        const { data } = await victim.user.api.GET('/v1/workspaces/{workspaceId}/exports', {
          params: { path: { workspaceId } },
        });
        expect(data?.exports).toHaveLength(1);
      },
    };
  },
  listFullExports: async (victim) => {
    const { params, secrets } = await victimsExport(victim);
    return { params: { workspaceId: params.workspaceId }, secrets };
  },
  getFullExport: async (victim) => victimsExport(victim),
  getFullExportDownloadLink: async (victim) => victimsExport(victim),
  // Aimed with the victim's own valid link, so only the gate can refuse it.
  getFullExportContent: async (victim) => {
    const exported = await victimsExport(victim);
    const { data: link } = await victim.user.api.GET(
      '/v1/workspaces/{workspaceId}/exports/{exportId}/download-link',
      { params: { path: exported.params } },
    );
    const query = Object.fromEntries(new URL(link?.url ?? '').searchParams);
    return { ...exported, query };
  },

  // The Task to find the victim's missing date must not be made, or linked to their record.
  makeFindDateTask: async ({ user, session }) => {
    const workspaceId = session.personalWorkspace.id;
    const title = `Victim's undated car ${randomUUID()}`;
    const { data: vehicle } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'vehicle', title, fields: { inspectionDueOn: 'missing' } },
    });
    if (!vehicle) throw new Error('The victim’s vehicle was not created');
    const attention = async () =>
      (
        await user.api.GET('/v1/workspaces/{workspaceId}/key-dates/attention', {
          params: { path: { workspaceId } },
        })
      ).data;
    const tasks = async () =>
      (
        await user.api.GET('/v1/workspaces/{workspaceId}/records', {
          params: { path: { workspaceId }, query: { module: 'productivity' } },
        })
      ).data;
    const [attentionBefore, tasksBefore] = [await attention(), await tasks()];
    return {
      params: { workspaceId },
      secrets: [title],
      body: { recordId: vehicle.id, fieldKey: 'inspectionDueOn', title: 'Planted task' },
      expectUnharmed: async () => {
        expect(await attention()).toEqual(attentionBefore);
        expect(await tasks()).toEqual(tasksBefore);
      },
    };
  },

  markTaskDone: atVictimsTask({ isDone: false }),
  reopenTask: atVictimsTask({ isDone: true }),
};
