/** More words than this in one question add cost, not meaning. */
export const MAX_SEARCH_TERMS = 8;

/**
 * The words a search looks for in what the user typed: lower-case letters and digits of any
 * script, each once, in the order typed. Symbols never reach the database as query syntax.
 */
export function searchTermsOf(text: string): readonly string[] {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return [...new Set(words)].slice(0, MAX_SEARCH_TERMS);
}

/** The terms as a PostgreSQL prefix query: every term must start a word, so typing "wash" finds "washing". */
export function prefixQueryOf(terms: readonly string[]): string {
  return terms.map((term) => `${term}:*`).join(' & ');
}
