import { describe, expect, it } from 'vitest';
import { cycleOfWord } from './cycle-of-word.js';

describe('the cycle a word names', () => {
  it.each([
    ['week', 'weekly'],
    ['weekly', 'weekly'],
    ['month', 'monthly'],
    ['monthly', 'monthly'],
    ['year', 'yearly'],
    ['yearly', 'yearly'],
  ] as const)('reads “%s” as %s, every one', (word, frequency) => {
    expect(cycleOfWord(word)).toEqual({ frequency, interval: 1 });
  });

  it('ignores case and the spaces around the word', () => {
    expect(cycleOfWord('  Monthly ')).toEqual({ frequency: 'monthly', interval: 1 });
    expect(cycleOfWord('YEAR')).toEqual({ frequency: 'yearly', interval: 1 });
  });

  it.each(['', 'fortnightly', 'every month', 'daily', '12', 'months'])(
    'does not read “%s”, as Omniva never guesses a cycle',
    (word) => {
      expect(cycleOfWord(word)).toBeUndefined();
    },
  );
});
