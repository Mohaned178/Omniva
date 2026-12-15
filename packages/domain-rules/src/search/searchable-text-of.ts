/** A hyphen, slash or dot between two letters or digits: the punctuation inside an identifier. */
const IDENTIFIER_PUNCTUATION = /(?<=[\p{L}\p{N}])[-/.]+(?=[\p{L}\p{N}])/gu;

/**
 * The text a search looks in for something the user wrote: the text with each hyphen, slash or
 * dot inside an identifier turned into a space, then the same with it removed. So "ABC-1234" is
 * found by "ABC", by "1234" and by "ABC1234". PostgreSQL would read "-1234" as a negative number.
 *
 * The database runs the same rule as its `search_text` function; change both together.
 */
export function searchableTextOf(text: string): string {
  return `${text.replace(IDENTIFIER_PUNCTUATION, ' ')} ${text.replace(IDENTIFIER_PUNCTUATION, '')}`;
}
