import { describe, expect, it } from 'vitest';
import { daysTodayCanBe } from './days-today-can-be.js';

describe('daysTodayCanBe', () => {
  it('spans every day it is somewhere on Earth, from twelve hours behind UTC to fourteen ahead', () => {
    expect(daysTodayCanBe(new Date('2027-03-06T10:00:00Z'))).toEqual({
      earliest: { year: 2027, month: 3, day: 5 },
      latest: { year: 2027, month: 3, day: 7 },
    });
  });

  it('is two days when no time zone has reached the next one yet', () => {
    expect(daysTodayCanBe(new Date('2027-03-06T09:59:00Z'))).toEqual({
      earliest: { year: 2027, month: 3, day: 5 },
      latest: { year: 2027, month: 3, day: 6 },
    });
  });
});
