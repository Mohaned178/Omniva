import { describe, expect, it } from 'vitest';
import { normalizedTags } from './normalized-tags.js';

describe('normalizedTags', () => {
  it('keeps tags in the order given, trimmed and in lower case', () => {
    expect(normalizedTags(['  Tax 2026 ', 'Garden'])).toEqual(['tax 2026', 'garden']);
  });

  it('counts a tag given twice, in any case or spacing, once', () => {
    expect(normalizedTags(['Tax', 'tax', 'TAX  ', 'garden  shed', 'Garden shed'])).toEqual([
      'tax',
      'garden shed',
    ]);
  });

  it('drops a tag that is only spaces', () => {
    expect(normalizedTags(['   ', 'tax'])).toEqual(['tax']);
  });

  it('leaves scripts without letter case as they were written', () => {
    expect(normalizedTags(['ضرائب'])).toEqual(['ضرائب']);
  });
});
