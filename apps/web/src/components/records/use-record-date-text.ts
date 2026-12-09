import { parseDateValue } from '@omniva/domain-rules';
import { useKeyDateText } from '@/components/key-dates/use-key-date-words';
import { useDayWording } from '@/components/ui/use-day-wording';

/**
 * A date as a record's page writes it: "3 Jan 2027" for a day, with its year always; a month
 * ("March 2027"), a missing date or a Timed Event as the user gave it.
 */
export function useRecordDateText(): (value: string) => string {
  const days = useDayWording();
  const keyDateText = useKeyDateText();
  return (value) =>
    parseDateValue(value)?.precision === 'exact' ? days.dated(value) : keyDateText(value);
}
