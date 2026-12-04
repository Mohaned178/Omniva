import { describe, expect, it } from 'vitest';
import type { CaptureSuggestionRule } from './capture-suggestion.js';
import { suggestForCapture } from './suggest-for-capture.js';

const INPUT = {
  capture: { id: 'c1', text: null, emailSender: null, emailSubject: null },
  otherCaptures: [],
  knownRecords: [],
};

const ruleSuggesting = (id: string, recordId: string): CaptureSuggestionRule => ({
  id,
  suggest: () => [{ ruleId: id, kind: 'matches_record', recordId, reason: 'because' }],
});

describe('suggesting what a Capture is', () => {
  it('gathers what every registered rule suggests, in the order they were registered', () => {
    const suggestions = suggestForCapture(
      [ruleSuggesting('first', 'a'), ruleSuggesting('second', 'b')],
      INPUT,
    );

    expect(suggestions.map(({ ruleId }) => ruleId)).toEqual(['first', 'second']);
  });

  it('suggests the same thing once when two rules agree', () => {
    const suggestions = suggestForCapture(
      [ruleSuggesting('first', 'a'), ruleSuggesting('second', 'a')],
      INPUT,
    );

    expect(suggestions.map(({ ruleId }) => ruleId)).toEqual(['first']);
  });

  it('suggests nothing when no rule has anything to say', () => {
    expect(suggestForCapture([], INPUT)).toEqual([]);
  });
});
