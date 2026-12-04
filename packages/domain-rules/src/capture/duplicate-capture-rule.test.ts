import { describe, expect, it } from 'vitest';
import { duplicateCaptureRule } from './duplicate-capture-rule.js';

const capture = (id: string, text: string | null) => ({
  id,
  text,
  emailSender: null,
  emailSubject: null,
});

function suggestFor(text: string | null, others: ReturnType<typeof capture>[]) {
  return duplicateCaptureRule.suggest({
    capture: capture('new', text),
    otherCaptures: others,
    knownRecords: [],
  });
}

describe('a possible duplicate Capture', () => {
  it('is another Capture in the Inbox with the same words', () => {
    const suggestions = suggestFor('Netflix renews on the 5th', [
      capture('old', 'netflix  renews on\nthe 5th'),
      capture('other', 'Something else entirely'),
    ]);

    expect(suggestions).toEqual([
      expect.objectContaining({ kind: 'possible_duplicate', captureId: 'old' }),
    ]);
  });

  it('is not itself', () => {
    expect(
      duplicateCaptureRule.suggest({
        capture: capture('same', 'Netflix renews on the 5th'),
        otherCaptures: [capture('same', 'Netflix renews on the 5th')],
        knownRecords: [],
      }),
    ).toEqual([]);
  });

  it('is never judged on a few words, which many Captures share', () => {
    expect(suggestFor('ok', [capture('old', 'ok')])).toEqual([]);
  });

  it('is never judged on a Capture with no text', () => {
    expect(suggestFor(null, [capture('old', null)])).toEqual([]);
  });
});
