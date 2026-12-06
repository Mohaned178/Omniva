import { describe, expect, it } from 'vitest';
import { csvOf } from './csv-of.js';

describe('csvOf', () => {
  it('writes a header and one line per row, each ending in CRLF', () => {
    expect(
      csvOf(
        ['Title', 'Cost'],
        [
          ['Car', 12],
          ['Boat', 5.5],
        ],
      ),
    ).toBe('Title,Cost\r\nCar,12\r\nBoat,5.5\r\n');
  });

  it('quotes a value holding a comma, a quote or a line break, doubling its quotes', () => {
    expect(csvOf(['A'], [['a, b'], ['say "hi"'], ['one\ntwo']])).toBe(
      'A\r\n"a, b"\r\n"say ""hi"""\r\n"one\ntwo"\r\n',
    );
  });

  it('leaves a missing value empty', () => {
    expect(csvOf(['A', 'B'], [[null, 'x']])).toBe('A,B\r\n,x\r\n');
  });

  it('keeps a spreadsheet from running a value that starts like a formula', () => {
    expect(csvOf(['A'], [['=SUM(A1)'], ['+1 call'], ['@cmd'], ['-x'], ['\tpad']])).toBe(
      "A\r\n'=SUM(A1)\r\n'+1 call\r\n'@cmd\r\n'-x\r\n'\tpad\r\n",
    );
  });

  it('leaves a negative number, which is no formula, as it is', () => {
    expect(csvOf(['A'], [[-5], ['-5'], ['-5.25']])).toBe('A\r\n-5\r\n-5\r\n-5.25\r\n');
  });
});
