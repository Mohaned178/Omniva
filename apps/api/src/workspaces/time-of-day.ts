import type { TimeOfDay } from '@omniva/schemas';

const MINUTES_PER_HOUR = 60;
const TWO_DIGITS = 2;

/** "22:30" as minutes after midnight, as quiet hours are stored and reasoned about. */
export function minutesOf(time: TimeOfDay): number {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

/** Minutes after midnight as "22:30". */
export function timeOfDayOf(minutes: number): TimeOfDay {
  const pad = (value: number): string => String(value).padStart(TWO_DIGITS, '0');
  return `${pad(Math.floor(minutes / MINUTES_PER_HOUR))}:${pad(minutes % MINUTES_PER_HOUR)}`;
}
