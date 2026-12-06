import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { OmnivaHarness } from './support/omniva-harness.js';
import { signedInUser } from './support/users.js';

const DAY_MS = 86_400_000;
const DAYS_TO_CHOOSE_FROM = 36_500;
/** A day of its own each run, so counts from an earlier run in the shared database never mix in. */
const VIEWED_AT = new Date(
  Date.parse('2031-01-01T10:00:00.000Z') + Math.floor(Math.random() * DAYS_TO_CHOOSE_FROM) * DAY_MS,
);
const DAY = VIEWED_AT.toISOString().slice(0, 10);

/** Cookie-free analytics on the public website (spec, Measurement). */
describe('page views of the public website', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    omniva.clock.setTo(VIEWED_AT);
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function viewsOn(day: string) {
    return (await omniva.measurements()).pageViews.filter((count) => count.day === day);
  }

  it('counts each view of a public page for its day, from a visitor with no session', async () => {
    const visitor = omniva.visitor();

    const first = await visitor.raw('POST', '/v1/page-views', { body: { page: 'pricing' } });
    await visitor.raw('POST', '/v1/page-views', { body: { page: 'pricing' } });
    await visitor.raw('POST', '/v1/page-views', { body: { page: 'home' } });

    expect(first.status).toBe(204);
    expect(await viewsOn(DAY)).toEqual([
      { day: DAY, page: 'home', views: 1 },
      { day: DAY, page: 'pricing', views: 2 },
    ]);
  });

  it('sets no cookie, and keeps nothing of who viewed', async () => {
    const response = await omniva
      .visitor()
      .raw('POST', '/v1/page-views', { body: { page: 'features' } });

    expect(response.headers.get('set-cookie')).toBeNull();
    expect(Object.keys((await viewsOn(DAY))[0] ?? {}).sort()).toEqual([
      'day',
      'page',
      'views',
    ]);
  });

  it('counts a signed-in user’s view without tying it to them', async () => {
    const user = await signedInUser(omniva);

    const response = await user.raw('POST', '/v1/page-views', { body: { page: 'faq' } });

    expect(response.status).toBe(204);
    expect(response.headers.get('set-cookie')).toBeNull();
    expect(await viewsOn(DAY)).toContainEqual({
      day: DAY,
      page: 'faq',
      views: 1,
    });
  });

  it('stops counting a flood of views from one address, without telling it so', async () => {
    const flood = omniva.visitor();
    const responses: Response[] = [];
    for (let view = 0; view < 61; view += 1) {
      responses.push(await flood.raw('POST', '/v1/page-views', { body: { page: 'privacy' } }));
    }

    expect(new Set(responses.map(({ status }) => status))).toEqual(new Set([204]));
    expect(await viewsOn(DAY)).toContainEqual({ day: DAY, page: 'privacy', views: 60 });
  });

  it('refuses a page that is not one of the public website’s, and anything else sent along', async () => {
    const visitor = omniva.visitor();

    const unknown = await visitor.raw('POST', '/v1/page-views', {
      body: { page: '/app/records/123' },
    });
    const withMore = await visitor.raw('POST', '/v1/page-views', {
      body: { page: 'home', referrer: 'https://example.test/?q=passport' },
    });

    expect(unknown.status).toBe(400);
    expect(withMore.status).toBe(400);
  });
});
