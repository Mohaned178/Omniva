import { describe, expect, it } from 'vitest';
import { m8Report } from './m8-report.js';
import type { ProductEventName, RecordedProductEvent } from './product-event.js';

const NOW = new Date('2027-06-15T12:00:00Z');
const at = (iso: string) => new Date(iso);
const minutesAfter = (start: Date, minutes: number) => new Date(start.getTime() + minutes * 60_000);

function event(
  name: ProductEventName,
  occurredAt: Date,
  fields: Partial<Omit<RecordedProductEvent, 'name' | 'occurredAt'>> = {},
): RecordedProductEvent {
  return {
    name,
    occurredAt,
    userId: null,
    subjectId: null,
    otherId: null,
    detail: null,
    ...fields,
  };
}

function recordsAdded(userId: string, count: number, from: Date): RecordedProductEvent[] {
  return Array.from({ length: count }, (_, index) =>
    event('record-added', minutesAfter(from, index), {
      userId,
      subjectId: `${userId}-record-${String(index)}`,
    }),
  );
}

describe('m8Report', () => {
  describe('activation: 10 or more items in the first week', () => {
    it('counts the users who added 10 records within 7 days of signing up', () => {
      const signedUp = at('2027-06-01T09:00:00Z');
      const events = [
        event('signed-up', signedUp, { userId: 'ana' }),
        ...recordsAdded('ana', 10, minutesAfter(signedUp, 60)),
        event('signed-up', signedUp, { userId: 'ben' }),
        ...recordsAdded('ben', 9, minutesAfter(signedUp, 60)),
        // Ben's tenth comes on day 8, too late to count.
        ...recordsAdded('ben', 1, at('2027-06-08T10:00:00Z')),
      ];

      expect(m8Report(events, NOW).activation).toEqual({
        count: 1,
        of: 2,
        share: 0.5,
        threshold: 0.6,
        passes: false,
      });
    });

    it('leaves out users whose first week has not ended yet', () => {
      const events = [
        event('signed-up', at('2027-06-10T09:00:00Z'), { userId: 'ana' }),
        ...recordsAdded('ana', 12, at('2027-06-10T10:00:00Z')),
      ];

      expect(m8Report(events, NOW).activation).toMatchObject({ count: 0, of: 0, share: null });
    });
  });

  describe('a useful reminder set within the first session', () => {
    it('counts the reminders set while the first session lasted, and their median time', () => {
      const started = at('2027-06-01T09:00:00Z');
      const events = [
        event('signed-up', started, { userId: 'ana' }),
        event('first-session-started', started, { userId: 'ana' }),
        event('reminder-set', minutesAfter(started, 4), { userId: 'ana', subjectId: 'a1' }),
        event('reminder-set', minutesAfter(started, 7), { userId: 'ana', subjectId: 'a2' }),
        event('first-session-ended', minutesAfter(started, 12), { userId: 'ana' }),
        event('signed-up', started, { userId: 'ben' }),
        event('first-session-started', started, { userId: 'ben' }),
        event('reminder-set', minutesAfter(started, 8), { userId: 'ben', subjectId: 'b1' }),
        event('signed-up', started, { userId: 'cy' }),
        event('first-session-started', started, { userId: 'cy' }),
        event('first-session-ended', minutesAfter(started, 3), { userId: 'cy' }),
        // After Cy's first session ended, so it does not count.
        event('reminder-set', minutesAfter(started, 30), { userId: 'cy', subjectId: 'c1' }),
      ];

      expect(m8Report(events, NOW).firstSessionReminder).toEqual({
        count: 2,
        of: 3,
        share: 2 / 3,
        threshold: 0.8,
        medianMinutes: 6,
        medianThresholdMinutes: 10,
        passes: false,
      });
    });

    it('ends a first session that was never finished an hour after it started', () => {
      const started = at('2027-06-01T09:00:00Z');
      const events = [
        event('signed-up', started, { userId: 'ana' }),
        event('first-session-started', started, { userId: 'ana' }),
        event('reminder-set', minutesAfter(started, 61), { userId: 'ana', subjectId: 'a1' }),
      ];

      expect(m8Report(events, NOW).firstSessionReminder).toMatchObject({ count: 0, of: 1 });
    });
  });

  describe('connection: items with at least one link', () => {
    it('shares out the records still kept that have a link, either way round', () => {
      const day = at('2027-06-01T09:00:00Z');
      const events = [
        ...recordsAdded('ana', 4, day),
        event('link-added', day, { userId: 'ana', subjectId: 'ana-record-0', otherId: 'me' }),
        event('link-added', day, {
          userId: 'ana',
          subjectId: 'ana-record-2',
          otherId: 'ana-record-1',
        }),
        event('link-removed', day, {
          userId: 'ana',
          subjectId: 'ana-record-2',
          otherId: 'ana-record-1',
        }),
        event('link-added', day, { userId: 'ana', subjectId: 'me', otherId: 'ana-record-3' }),
        event('record-removed', day, { userId: 'ana', subjectId: 'ana-record-3' }),
      ];

      // Kept: records 0, 1 and 2. Linked: record 0 only.
      expect(m8Report(events, NOW).connection).toEqual({
        count: 1,
        of: 3,
        share: 1 / 3,
        threshold: 0.5,
        passes: false,
      });
    });
  });

  describe('return: monthly active at 3 months', () => {
    it('counts the users active in the third calendar month after the one they signed up in', () => {
      const events = [
        event('signed-up', at('2027-02-20T09:00:00Z'), { userId: 'ana' }),
        event('active-in-month', at('2027-05-02T09:00:00Z'), { userId: 'ana' }),
        event('signed-up', at('2027-02-03T09:00:00Z'), { userId: 'ben' }),
        event('active-in-month', at('2027-04-02T09:00:00Z'), { userId: 'ben' }),
        // Signed up in April: their third month (July) has not come yet.
        event('signed-up', at('2027-04-03T09:00:00Z'), { userId: 'cy' }),
      ];

      expect(m8Report(events, NOW).monthlyReturn).toEqual({
        count: 1,
        of: 2,
        share: 0.5,
        threshold: 0.4,
        passes: true,
      });
    });
  });

  describe('nothing slips: at least one save over 3 months', () => {
    it('counts the users active in the last 3 months who had a reminder save something', () => {
      const events = [
        event('active-in-month', at('2027-04-05T09:00:00Z'), { userId: 'ana' }),
        event('save', at('2027-05-05T09:00:00Z'), { userId: 'ana', subjectId: 'a1' }),
        event('active-in-month', at('2027-06-01T09:00:00Z'), { userId: 'ben' }),
        // Active only before the last 3 months: not counted at all.
        event('active-in-month', at('2027-02-01T09:00:00Z'), { userId: 'cy' }),
        event('save', at('2027-02-05T09:00:00Z'), { userId: 'cy', subjectId: 'c1' }),
      ];

      expect(m8Report(events, NOW).saves).toEqual({
        count: 1,
        of: 2,
        share: 0.5,
        threshold: 0.5,
        passes: true,
      });
    });
  });

  it('observes the Starting points chosen, captures by channel and identity-document uploads', () => {
    const day = at('2027-06-01T09:00:00Z');
    const events = [
      event('starting-point-chosen', day, { detail: 'carAndThings' }),
      event('starting-point-chosen', day, { detail: 'carAndThings' }),
      event('starting-point-chosen', day, { detail: 'none' }),
      event('capture-added', day, { userId: 'ana', detail: 'email' }),
      event('capture-added', day, { userId: 'ana', detail: 'app' }),
      event('capture-added', day, { userId: 'ben', detail: 'app' }),
      event('identity-document-uploaded', day, { userId: 'ana', subjectId: 'f1' }),
      event('identity-document-uploaded', day, { userId: 'ana', subjectId: 'f2' }),
      event('identity-document-uploaded', day, { userId: 'ben', subjectId: 'f3' }),
    ];

    const report = m8Report(events, NOW);

    expect(report.startingPoints).toEqual({ carAndThings: 2, none: 1 });
    expect(report.capturesByChannel).toEqual({ email: 1, app: 2 });
    expect(report.identityDocumentUploads).toEqual({ uploads: 3, users: 2 });
  });

  it('says no criterion passes or fails before anyone is measured', () => {
    const report = m8Report([], NOW);

    expect(report.activation).toMatchObject({ of: 0, share: null, passes: null });
    expect(report.firstSessionReminder).toMatchObject({ medianMinutes: null, passes: null });
  });
});
