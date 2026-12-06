import { foldedText } from '../records/folded-text.js';
import type { CaptureSuggestionRule } from './capture-suggestion.js';

/** Short notes such as "ok" are in many Captures; only longer text says the same thing twice. */
const MIN_DUPLICATE_TEXT_LENGTH = 12;

/** The same subscription forwarded and typed, or forwarded twice: another Capture with the same words (spec F76). */
export const duplicateCaptureRule: CaptureSuggestionRule = {
  id: 'same-words-in-inbox',
  suggest({ capture, otherCaptures }) {
    const words = capture.text === null ? '' : foldedText(capture.text);
    if (words.length < MIN_DUPLICATE_TEXT_LENGTH) return [];
    return otherCaptures
      .filter((other) => other.id !== capture.id && other.text !== null)
      .filter((other) => foldedText(other.text ?? '') === words)
      .map((other) => ({
        ruleId: 'same-words-in-inbox',
        kind: 'possible_duplicate' as const,
        captureId: other.id,
        reason: 'Another Capture in the Inbox says the same thing.',
      }));
  },
};
