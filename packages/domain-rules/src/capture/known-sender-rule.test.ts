import { describe, expect, it } from 'vitest';
import { knownSenderRule } from './known-sender-rule.js';

const FORWARDER = 'me@mail.example.test';

function suggestFor(
  text: string | null,
  records: readonly { id: string; names: readonly string[] }[],
) {
  return knownSenderRule.suggest({
    capture: { id: 'c1', text, emailSender: FORWARDER, emailSubject: null },
    otherCaptures: [],
    knownRecords: records,
  });
}

describe('an email from a known sender', () => {
  it('matches the subscription named after the company it came from', () => {
    const suggestions = suggestFor(
      'Fwd: Your receipt\n\nFrom: Netflix <billing@mail.netflix.com>',
      [
        { id: 'sub-1', names: ['Netflix', 'Netflix'] },
        { id: 'sub-2', names: ['Spotify'] },
      ],
    );

    expect(suggestions).toEqual([
      expect.objectContaining({ kind: 'matches_record', recordId: 'sub-1' }),
    ]);
  });

  it('matches a name that only starts with the company', () => {
    const suggestions = suggestFor('From: help@spotify.com', [
      { id: 'sub-1', names: ['Spotify Family plan'] },
    ]);

    expect(suggestions).toHaveLength(1);
  });

  it('knows a company behind a country domain', () => {
    const suggestions = suggestFor('From: noreply@vodafone.co.uk', [
      { id: 'sub-1', names: ['Vodafone'] },
    ]);

    expect(suggestions).toHaveLength(1);
  });

  it('is not fooled by a company name inside another word', () => {
    const suggestions = suggestFor('From: a@hulu.com', [{ id: 'sub-1', names: ['Shulumo'] }]);

    expect(suggestions).toEqual([]);
  });

  it('does not take the address that forwarded it for the sender', () => {
    const suggestions = suggestFor(`From: ${FORWARDER}`, [{ id: 'sub-1', names: ['Example'] }]);

    expect(suggestions).toEqual([]);
  });

  it('suggests nothing for a Capture with no email address in it', () => {
    expect(suggestFor('Netflix 12.99 monthly', [{ id: 'sub-1', names: ['Netflix'] }])).toEqual([]);
    expect(suggestFor(null, [{ id: 'sub-1', names: ['Netflix'] }])).toEqual([]);
  });

  it('names each record once, however many addresses point to it', () => {
    const suggestions = suggestFor('a@netflix.com b@mail.netflix.com', [
      { id: 'sub-1', names: ['Netflix'] },
    ]);

    expect(suggestions).toHaveLength(1);
  });

  it('says why', () => {
    const [suggestion] = suggestFor('From: a@netflix.com', [{ id: 'sub-1', names: ['Netflix'] }]);

    expect(suggestion?.reason).toContain('netflix.com');
  });
});
