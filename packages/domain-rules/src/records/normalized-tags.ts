import { foldedText } from './folded-text.js';

/** The tag as Omniva keeps it, so a filter finds it however it was typed; empty if blank. */
export function normalizedTag(tag: string): string {
  return foldedText(tag);
}

/** A record's tags as Omniva keeps them, each given once, in the order given. */
export function normalizedTags(tags: readonly string[]): readonly string[] {
  return [...new Set(tags.map(normalizedTag).filter((tag) => tag !== ''))];
}
