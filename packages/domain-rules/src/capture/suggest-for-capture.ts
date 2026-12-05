import type {
  CaptureSuggestion,
  CaptureSuggestionInput,
  CaptureSuggestionRule,
} from './capture-suggestion.js';

function aboutWhat(suggestion: CaptureSuggestion): string {
  switch (suggestion.kind) {
    case 'matches_record':
      return `${suggestion.kind}:${suggestion.recordId}`;
    case 'possible_duplicate':
      return `${suggestion.kind}:${suggestion.captureId}`;
    case 'create_trip':
      return suggestion.kind;
    default: {
      const unknownKind: never = suggestion;
      throw new Error(`Unknown suggestion ${JSON.stringify(unknownKind)}`);
    }
  }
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
