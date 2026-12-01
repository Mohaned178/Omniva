import type {
  CaptureSuggestion,
  CaptureSuggestionInput,
  CaptureSuggestionRule,
} from './capture-suggestion.js';

function aboutWhat(suggestion: CaptureSuggestion): string {
  return suggestion.kind === 'matches_record'
    ? `${suggestion.kind}:${suggestion.recordId}`
    : `${suggestion.kind}:${suggestion.captureId}`;
}

/**
 * What every rule suggests about the Capture, in the order the rules were registered. Two
 * rules saying the same thing about the same record or Capture are heard once, from the first.
 */
export function suggestForCapture(
  rules: readonly CaptureSuggestionRule[],
  input: CaptureSuggestionInput,
): readonly CaptureSuggestion[] {
  const heard = new Map<string, CaptureSuggestion>();
  for (const rule of rules) {
    for (const suggestion of rule.suggest(input)) {
      const about = aboutWhat(suggestion);
      if (!heard.has(about)) heard.set(about, suggestion);
    }
  }
  return [...heard.values()];
}
