/**
 * A record's tags as Omniva keeps them: trimmed, with runs of spaces made one, in lower case,
 * and each given once, so filtering by a tag finds every record carrying it however it was
 * typed.
 */
export function normalizedTags(tags: readonly string[]): readonly string[] {
  const normalized = tags
    .map((tag) => tag.trim().replace(/\s+/gu, ' ').toLowerCase())
    .filter((tag) => tag !== '');
  return [...new Set(normalized)];
}
