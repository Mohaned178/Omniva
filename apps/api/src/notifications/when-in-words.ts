import { distanceInWords, type DatedKeyDate } from '@omniva/domain-rules';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * "in 5 days, on 6 March 2027", "today, 6 March 2027" or "sometime in March 2027", for the
 * emails that tell a Key date. `daysLeft` is whole days from today; a month-only date counts
 * from its first day.
 */
export function whenInWords({ precision, day }: DatedKeyDate, daysLeft: number): string {
  const month = MONTH_NAMES[day.month - 1] ?? String(day.month);
  if (precision === 'month') return `sometime in ${month} ${String(day.year)}`;
  const onDay = `${String(day.day)} ${month} ${String(day.year)}`;
  const distance = distanceInWords(daysLeft);
  if (distance.unit === 'today') return `today, ${onDay}`;
  const unit = distance.count === 1 ? distance.unit.slice(0, -1) : distance.unit;
  return `in ${String(distance.count)} ${unit}, on ${onDay}`;
}
