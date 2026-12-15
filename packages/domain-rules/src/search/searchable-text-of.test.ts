import { describe, expect, it } from 'vitest';
import { searchableTextOf } from './searchable-text-of.js';

/** The words a search could find in the text, as PostgreSQL's simple parser splits them. */
function wordsOf(text: string): string[] {
  return (
    searchableTextOf(text)
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  );
}

describe('the text a search looks in', () => {
  it.each([
    ['a plate', 'ABC-1234', ['abc', '1234', 'abc1234']],
    ['a number with slashes', '12/345/67', ['12', '345', '67', '1234567']],
    ['a number with dots', 'A.B.123', ['a', 'b', '123', 'ab123']],
  ])('holds %s whole, by its parts and with its punctuation left out', (_name, text, words) => {
    expect(wordsOf(text)).toEqual(expect.arrayContaining(words));
  });

  it('never leaves a hyphen glued to digits, which would read as a negative number', () => {
    expect(searchableTextOf('ABC-1234')).not.toMatch(/-\d/);
  });

  it('leaves plain words and punctuation outside an identifier as they are', () => {
    expect(wordsOf('Washing machine - blue, (spare)')).toEqual([
      'washing',
      'machine',
      'blue',
      'spare',
      'washing',
      'machine',
      'blue',
      'spare',
    ]);
    expect(searchableTextOf('Rent - June')).toContain('Rent - June');
  });

  it('has no words for no text', () => {
    expect(wordsOf('')).toEqual([]);
  });
});
