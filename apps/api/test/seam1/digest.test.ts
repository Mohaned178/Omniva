import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MAIL_ARRIVAL_TIMEOUT_MS, type CaughtMessageWithBody } from './support/mail-catcher.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** A Monday, 09:00 UTC: the day the users here sign up, so their first digest is a week on. */
const SIGN_UP = new Date('2027-03-01T09:00:00.000Z');
const FIRST_DIGEST_MORNING = '2027-03-08T08:00:00.000Z';
const DIGEST_SUBJECT = 'Your Omniva digest';

interface DigestUser {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
}

type Fields = Record<string, string | number>;

/** The weekly digest: calm, in the user's time zone, each entry something to act on (spec E59–E64, F77). */
describe('the digest', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newUser(): Promise<DigestUser> {
    omniva.clock.setTo(SIGN_UP);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, email: session.user.email, workspaceId: session.personalWorkspace.id };
  }

  async function newRecord(
    { visitor, workspaceId }: DigestUser,
    typeKey: string,
    title: string,
    fields: Fields = {},
    recurrence?: { rule: string; isAutoRenewing: boolean },
  ): Promise<string> {
    const { data, error } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields, ...(recurrence !== undefined && { recurrence }) },
    });
    if (!data) throw new Error(`The ${typeKey} was not created: ${JSON.stringify(error)}`);
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  /** Moves the clock to the moment and lets the worker check for due reminders and digests. */
  async function itIs(iso: string): Promise<void> {
    omniva.clock.setTo(new Date(iso));
    await omniva.remindersChecked();
    await omniva.digestsChecked();
  }

  async function digestsTo({ email }: DigestUser): Promise<readonly CaughtMessageWithBody[]> {
    return (await omniva.mail.fullMessagesTo(email)).filter(({ subject }) =>
      subject.startsWith(DIGEST_SUBJECT),
    );
  }

  async function settingsOf({ visitor, workspaceId }: DigestUser) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/digest/settings', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error('The digest settings were not returned');
    return data;
  }

  async function chooseSettings(
    { visitor, workspaceId }: DigestUser,
    settings: {
      readonly cadence: 'weekly' | 'fortnightly' | 'monthly';
      readonly suggestsConnections: boolean;
      readonly saysWhenQuiet: boolean;
    },
  ): Promise<void> {
    const { response } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/digest/settings', {
      params: { path: { workspaceId } },
      body: settings,
    });
    expect(response.status).toBe(200);
  }

  async function latestDigest({ visitor, workspaceId }: DigestUser) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/digest', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error('The latest digest was not returned');
    return data.digest;
  }

  /** What a busy week holds: dates coming up, decisions, the Inbox, connections and an insight. */
  async function aBusyWeek(user: DigestUser) {
    const car = await newRecord(user, 'vehicle', 'Family car', {
      registrationExpiresOn: '2027-03-12',
    });
    await newRecord(user, 'vehicle', 'Van');
    await newRecord(user, 'vehicle', 'Truck');
    await newRecord(user, 'insurance_policy', 'Car insurance', { renewsOn: '2027-12-01' });
    const yearly = { rule: 'FREQ=YEARLY', isAutoRenewing: true };
    await newRecord(user, 'subscription', 'Streaming', { renewsOn: '2027-03-25' }, yearly);
    await newRecord(user, 'subscription', 'Music', { renewsOn: '2027-04-20' }, yearly);
    await newRecord(user, 'free_trial', 'Cloud trial', { trialEndsOn: '2027-03-14' });
    await user.visitor.api.POST('/v1/workspaces/{workspaceId}/captures', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { text: 'A letter from the bank' },
    });
    return { car };
  }

  it('comes weekly by default, on the first Monday morning after sign-up, once', async () => {
    const user = await newUser();

    expect(await settingsOf(user)).toEqual({
      cadence: 'weekly',
      suggestsConnections: true,
      saysWhenQuiet: true,
    });
    await itIs('2027-03-01T12:00:00.000Z');
    await itIs('2027-03-07T12:00:00.000Z');
    await itIs('2027-03-08T07:59:00.000Z');
    expect(await digestsTo(user)).toEqual([]);

    await itIs(FIRST_DIGEST_MORNING);
    await itIs('2027-03-08T12:00:00.000Z');
    await itIs('2027-03-09T12:00:00.000Z');

    expect(await digestsTo(user)).toHaveLength(1);
  });

  it('tells what is coming up, what to decide, what to sort, what to connect and one insight', async () => {
    const user = await newUser();
    await aBusyWeek(user);

    await itIs(FIRST_DIGEST_MORNING);

    const digest = await latestDigest(user);
    expect(digest).toMatchObject({
      dueOn: '2027-03-08',
      cadence: 'weekly',
      isQuietWeek: false,
      inboxCaptures: 1,
    });
    expect(digest?.comingUp.map(({ recordTitle }) => recordTitle)).toEqual(['Family car']);
    expect(digest?.decisions.map(({ recordTitle }) => recordTitle).sort()).toEqual([
      'Cloud trial',
      'Streaming',
    ]);
    expect(digest?.connectionSuggestions).toHaveLength(2);
    expect(digest?.insight).toContain('3 commitments');
    const [email] = await digestsTo(user);
    expect(email?.text).toContain('Family car');
    expect(email?.text).toContain('Cloud trial');
    expect(email?.text).toContain('Inbox');
  });

  it('offers at most two connection suggestions, and none once the user switches them off', async () => {
    const user = await newUser();
    await aBusyWeek(user);
    await chooseSettings(user, {
      cadence: 'weekly',
      suggestsConnections: false,
      saysWhenQuiet: true,
    });

    await itIs(FIRST_DIGEST_MORNING);

    expect((await latestDigest(user))?.connectionSuggestions).toEqual([]);
    expect((await digestsTo(user))[0]?.text).not.toContain('Van');
  });

  it('lets the user act on an entry: opening it, marking it done or snoozing it keeps it out of the next digest', async () => {
    const user = await newUser();
    const { car } = await aBusyWeek(user);
    await itIs(FIRST_DIGEST_MORNING);
    const [email] = await digestsTo(user);
    expect(email?.text).toContain(`http://localhost:3000/app/records/${car}`);

    const { response } = await user.visitor.api.PUT(
      '/v1/workspaces/{workspaceId}/records/{recordId}/key-dates/{fieldKey}/reminder',
      {
        params: {
          path: {
            workspaceId: user.workspaceId,
            recordId: car,
            fieldKey: 'registrationExpiresOn',
          },
        },
        body: { date: '2027-03-12', status: 'handled' },
      },
    );
    await omniva.recordChangesPassedOn();
    await itIs('2027-03-15T08:00:00.000Z');

    expect(response.status).toBe(200);
    const next = await latestDigest(user);
    expect(next?.dueOn).toBe('2027-03-15');
    expect(next?.comingUp.map(({ recordTitle }) => recordTitle)).not.toContain('Family car');
  });

  it('follows the cadence the user chooses: every two weeks, or monthly', async () => {
    const fortnightly = await newUser();
    await chooseSettings(fortnightly, {
      cadence: 'fortnightly',
      suggestsConnections: true,
      saysWhenQuiet: true,
    });
    const monthly = await newUser();
    await chooseSettings(monthly, {
      cadence: 'monthly',
      suggestsConnections: true,
      saysWhenQuiet: true,
    });

    for (const monday of ['2027-03-08', '2027-03-15', '2027-03-22', '2027-03-29', '2027-04-05']) {
      await itIs(`${monday}T09:00:00.000Z`);
    }

    // The mail catcher can take a moment to show the newest message when the machine is busy,
    // for either user.
    await expect
      .poll(async () => (await digestsTo(fortnightly)).length, { timeout: MAIL_ARRIVAL_TIMEOUT_MS })
      .toBe(3); // of five Mondays, every other one
    await expect
      .poll(async () => (await digestsTo(monthly)).length, { timeout: MAIL_ARRIVAL_TIMEOUT_MS })
      .toBe(1);
    expect(await digestsTo(monthly)).toHaveLength(1);
    // Five sweeps and a mail wait add up on a busy CI machine, so this test gets twice the usual time.
  }, 60_000);

  it('arrives in the user’s own morning, in their time zone', async () => {
    const user = await newUser();
    await user.visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { timeZone: 'Asia/Tokyo', quietHours: null },
    });

    await itIs('2027-03-07T22:59:00.000Z'); // 07:59 on Monday in Tokyo
    const before = await digestsTo(user);
    await itIs('2027-03-07T23:00:00.000Z'); // 08:00

    expect(before).toEqual([]);
    expect(await digestsTo(user)).toHaveLength(1);
  });

  it('waits out quiet hours and goes out when they end', async () => {
    const user = await newUser();
    await user.visitor.api.PUT('/v1/workspaces/{workspaceId}/settings', {
      params: { path: { workspaceId: user.workspaceId } },
      body: { timeZone: 'UTC', quietHours: { startsAt: '06:00', endsAt: '10:00' } },
    });

    await itIs('2027-03-08T09:59:00.000Z');
    const inQuietHours = await digestsTo(user);
    await itIs('2027-03-08T10:00:00.000Z');

    expect(inQuietHours).toEqual([]);
    expect(await digestsTo(user)).toHaveLength(1);
  });

  it('sends one line in a quiet week, and nothing once the user turns that off', async () => {
    const wantsTheLine = await newUser();
    const doesNot = await newUser();
    await chooseSettings(doesNot, {
      cadence: 'weekly',
      suggestsConnections: true,
      saysWhenQuiet: false,
    });

    await itIs(FIRST_DIGEST_MORNING);

    const [line] = await digestsTo(wantsTheLine);
    expect(
      line?.text
        .trim()
        .split('\n')
        .filter((text) => text.trim() !== '').length,
    ).toBeLessThanOrEqual(3);
    expect(line?.text).toContain('Nothing needs you');
    expect((await latestDigest(wantsTheLine))?.isQuietWeek).toBe(true);
    expect(await digestsTo(doesNot)).toEqual([]);
    expect(await latestDigest(doesNot)).toBeNull();
  });

  it('keeps a reminder that waits for the digest in it, however far off its date is', async () => {
    const user = await newUser();
    // The Type's default reminder comes 30 days before: a digest-bound reminder, 52 days off.
    const car = await newRecord(user, 'vehicle', 'Estate', { registrationExpiresOn: '2027-04-29' });
    await itIs('2027-03-29T12:00:00.000Z'); // the reminder is delivered, 31 days before
    await itIs('2027-03-31T12:00:00.000Z'); // 29 days before: the reminder has come

    await itIs('2027-04-05T08:00:00.000Z');

    const digest = await latestDigest(user);
    expect(digest?.comingUp).toEqual([
      expect.objectContaining({ recordId: car, recordTitle: 'Estate', daysUntil: 24 }),
    ]);
  });
});
