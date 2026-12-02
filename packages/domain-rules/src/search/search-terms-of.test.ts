import { describe, expect, it } from 'vitest';
import { MAX_SEARCH_TERMS, prefixQueryOf, searchTermsOf } from './search-terms-of.js';

describe('the words a search looks for', () => {
  it('are the words typed, in lower case', () => {
    expect(searchTermsOf('Washing  Machine')).toEqual(['washing', 'machine']);
  });

  it('leave out punctuation, so a typed symbol never breaks the search', () => {
    expect(searchTermsOf(`o'brien & (sons) | !x:*`)).toEqual(['o', 'brien', 'sons', 'x']);
  });

  it('keep letters of any script and digits', () => {
    expect(searchTermsOf('فاتورة 2027 café')).toEqual(['فاتورة', '2027', 'café']);
  });

  it('name each word once', () => {
    expect(searchTermsOf('car CAR car')).toEqual(['car']);
  });

  it('are none when only symbols were typed', () => {
    expect(searchTermsOf(' ?! ')).toEqual([]);
  });

  it('stop at a few words, so one question stays cheap', () => {
    const typed = Array.from(
      { length: MAX_SEARCH_TERMS + 5 },
      (_, index) => `word${String(index)}`,
    );
    expect(searchTermsOf(typed.join(' '))).toHaveLength(MAX_SEARCH_TERMS);
  });
});

describe('the query a search asks the database', () => {
  it('needs every word to start a word of the record', () => {
    expect(prefixQueryOf(['washing', 'mach'])).toBe('washing:* & mach:*');
  });
});
