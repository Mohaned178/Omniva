import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface Member {
  readonly visitor: Visitor;
  readonly workspaceId: string;
}

/** The calendar feed: dates for the user's own calendar app, by a secret link (spec L138). */
describe('the calendar feed', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, workspaceId: session.personalWorkspace.id };
  }

  async function create(
    { visitor, workspaceId }: Member,
    typeKey: string,
    title: string,
    fields: Record<string, string>,
  ): Promise<string> {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey, title, fields },
    });
    if (!data) throw new Error(`The ${typeKey} was not created`);
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  async function settingsOf({ visitor, workspaceId }: Member) {
    const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/calendar-feed', {
      params: { path: { workspaceId } },
    });
    if (!data) throw new Error('The calendar feed settings were not returned');
    return data;
  }

  async function chooseFeed(
    { visitor, workspaceId }: Member,
    body: { isOn: boolean; titles: 'minimal' | 'full' },
  ) {
    const { data } = await visitor.api.PUT('/v1/workspaces/{workspaceId}/calendar-feed', {
      params: { path: { workspaceId } },
      body,
    });
    if (!data) throw new Error('The calendar feed was not updated');
    return data;
  }

  /** What a calendar app gets from the link: no session, no cookies. */
  async function fetchFeed(url: string): Promise<Response> {
    return omniva.visitor().follow(url);
  }

  async function feedText(url: string | null): Promise<string> {
    const response = await fetchFeed(url ?? '');
    expect(response.status).toBe(200);
    return response.text();
  }

  function summariesOf(text: string): readonly string[] {
    return text
      .split('\r\n')
      .filter((line) => line.startsWith('SUMMARY:'))
      .map((line) => line.slice('SUMMARY:'.length));
  }

  it('is off by default, and says in plain words what leaves Omniva when it is on', async () => {
    const member = await newMember();

    const settings = await settingsOf(member);

    expect(settings).toMatchObject({ isOn: false, titles: 'minimal', url: null });
    expect(settings.notice).toMatch(/leave Omniva/i);
    expect(settings.notice).toMatch(/anyone who has the link/i);
    expect(settings.notice).not.toMatch(/end-to-end/i);
  });

  it('gives a secret link once it is on, which a calendar app opens with no session', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });

    const settings = await chooseFeed(member, { isOn: true, titles: 'minimal' });

    expect(settings.isOn).toBe(true);
    const response = await fetchFeed(settings.url ?? '');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/^text\/calendar/);
    const text = await response.text();
    expect(text.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(text).toContain('DTSTART;VALUE=DATE:20270310');
  });

  it('shows no title of the user’s by default, only that a date or an event is there', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });
    await create(member, 'booking', 'Flight to Berlin', {
      startsAt: '2027-03-26T18:00+01:00[Europe/Berlin]',
    });

    const { url } = await chooseFeed(member, { isOn: true, titles: 'minimal' });

    const text = await feedText(url);
    expect(text).not.toContain('Family car');
    expect(text).not.toContain('Flight to Berlin');
    expect([...summariesOf(text)].sort()).toEqual(['Event', 'Important date']);
  });

  it('shows the titles when the user chooses full titles, and a timed start in UTC', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });
    await create(member, 'booking', 'Flight to Berlin', {
      startsAt: '2027-03-26T18:00+01:00[Europe/Berlin]',
    });

    const { url } = await chooseFeed(member, { isOn: true, titles: 'full' });

    const text = await feedText(url);
    expect([...summariesOf(text)].sort()).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Flight to Berlin'),
        expect.stringContaining('Family car'),
      ]),
    );
    expect(text).toContain('DTSTART:20270326T170000Z');
  });

  it('shows a date years ahead, such as a passport that expires in two years', async () => {
    const member = await newMember();
    await create(member, 'passport', 'My passport', { expiresOn: '2029-02-01' });
    const { url } = await chooseFeed(member, { isOn: true, titles: 'full' });

    expect(await feedText(url)).toContain('DTSTART;VALUE=DATE:20290201');
  });

  it('starts again with minimal titles once it has been off', async () => {
    const member = await newMember();
    await chooseFeed(member, { isOn: true, titles: 'full' });

    const off = await chooseFeed(member, { isOn: false, titles: 'full' });

    expect(off.titles).toBe('minimal');
    expect((await settingsOf(member)).titles).toBe('minimal');
    expect((await chooseFeed(member, { isOn: true, titles: 'minimal' })).titles).toBe('minimal');
  });

  it('keeps the same link when the titles change, so the calendar app keeps its subscription', async () => {
    const member = await newMember();
    await create(member, 'vehicle', 'Family car', { registrationExpiresOn: '2027-03-10' });
    const first = await chooseFeed(member, { isOn: true, titles: 'minimal' });

    const second = await chooseFeed(member, { isOn: true, titles: 'full' });

    expect(second.url).toBe(first.url);
    expect(await feedText(first.url)).toContain('Family car');
  });

  it('leaves out archived records and dates known only to the month', async () => {
    const member = await newMember();
    const archived = await create(member, 'vehicle', 'Sold car', {
      registrationExpiresOn: '2027-03-12',
    });
    await create(member, 'vehicle', 'Month car', { registrationExpiresOn: '2027-04' });
    await create(member, 'vehicle', 'Dated car', { registrationExpiresOn: '2027-03-14' });
    await member.visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId: member.workspaceId, recordId: archived } },
    });
    await omniva.recordChangesPassedOn();
    const { url } = await chooseFeed(member, { isOn: true, titles: 'full' });

    const text = await feedText(url);

    expect(text).toContain('Dated car');
    expect(text).not.toContain('Sold car');
    expect(text).not.toContain('Month car');
  });

  it('keeps one entry per occurrence of a date that repeats, with a lasting id', async () => {
    const member = await newMember();
    await member.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: member.workspaceId } },
      body: {
        typeKey: 'subscription',
        title: 'Streaming',
        fields: { renewsOn: '2027-03-20' },
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
      },
    });
    await omniva.recordChangesPassedOn();
    const { url } = await chooseFeed(member, { isOn: true, titles: 'full' });

    const first = await feedText(url);
    const again = await feedText(url);

    const ids = first.split('\r\n').filter((line) => line.startsWith('UID:'));
    expect(ids.length).toBeGreaterThan(6);
    expect(new Set(ids).size).toBe(ids.length);
    expect(again.split('\r\n').filter((line) => line.startsWith('UID:'))).toEqual(ids);
  });

  it('stops the link at once when the feed is turned off, and a new one is a different link', async () => {
    const member = await newMember();
    const on = await chooseFeed(member, { isOn: true, titles: 'minimal' });

    const off = await chooseFeed(member, { isOn: false, titles: 'minimal' });

    expect(off).toMatchObject({ isOn: false, url: null });
    expect((await fetchFeed(on.url ?? '')).status).toBe(404);
    const again = await chooseFeed(member, { isOn: true, titles: 'minimal' });
    expect(again.url).not.toBe(on.url);
    expect((await fetchFeed(on.url ?? '')).status).toBe(404);
    expect((await fetchFeed(again.url ?? '')).status).toBe(200);
  });

  it('stops the old link when the user makes a new one', async () => {
    const member = await newMember();
    const first = await chooseFeed(member, { isOn: true, titles: 'full' });

    const { data: replaced } = await member.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/calendar-feed/link',
      { params: { path: { workspaceId: member.workspaceId } } },
    );

    expect(replaced?.url).toBeTruthy();
    expect(replaced?.url).not.toBe(first.url);
    expect(replaced?.titles).toBe('full');
    expect((await fetchFeed(first.url ?? '')).status).toBe(404);
    expect((await fetchFeed(replaced?.url ?? '')).status).toBe(200);
  });

  it('refuses a new link while the feed is off, as there is nothing to subscribe to', async () => {
    const member = await newMember();

    const response = await member.visitor.raw(
      'post',
      '/v1/workspaces/{workspaceId}/calendar-feed/link',
      { params: { workspaceId: member.workspaceId } },
    );

    expect(response.status).toBe(409);
    expect((await settingsOf(member)).url).toBeNull();
  });

  it('answers a link that never existed exactly as one that was revoked', async () => {
    const member = await newMember();
    const { url } = await chooseFeed(member, { isOn: true, titles: 'minimal' });
    await chooseFeed(member, { isOn: false, titles: 'minimal' });
    const unknown = new URL(url ?? '');
    unknown.pathname = `${unknown.pathname.slice(0, -43)}${'a'.repeat(43)}`;

    const revoked = await fetchFeed(url ?? '');
    const never = await fetchFeed(unknown.toString());
    const malformed = await fetchFeed(`${unknown.origin}/v1/calendar-feed/short`);

    expect(revoked.status).toBe(404);
    expect(never.status).toBe(404);
    expect(malformed.status).toBe(404);
    expect(await revoked.text()).toBe(await never.text());
  });

  it('keeps each workspace’s dates to its own link', async () => {
    const mine = await newMember();
    const theirs = await newMember();
    await create(mine, 'vehicle', 'My car', { registrationExpiresOn: '2027-03-10' });
    await create(theirs, 'vehicle', 'Their car', { registrationExpiresOn: '2027-03-11' });
    const { url } = await chooseFeed(mine, { isOn: true, titles: 'full' });
    await chooseFeed(theirs, { isOn: true, titles: 'full' });

    const text = await feedText(url);

    expect(text).toContain('My car');
    expect(text).not.toContain('Their car');
  });

  it('keeps the secret out of the settings of anyone but the workspace’s owner', async () => {
    const owner = await newMember();
    const intruder = await newMember();
    const { url } = await chooseFeed(owner, { isOn: true, titles: 'full' });

    const response = await intruder.visitor.raw(
      'get',
      '/v1/workspaces/{workspaceId}/calendar-feed',
      {
        params: { workspaceId: owner.workspaceId },
      },
    );

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain(new URL(url ?? '').pathname.split('/').pop());
  });
});
