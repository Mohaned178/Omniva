import { isoDayOf, spotDate } from '@omniva/domain-rules';
import { useState } from 'react';
import { useWorkspaceToday } from '@/components/overview/use-workspace-today';

/**
 * Date spotting for Quick add (GLOSSARY.md, story 147): the day, as `YYYY-MM-DD`, the text holds
 * and the user has not turned down, or nothing. It offers nothing until the workspace's time zone
 * is known (a day with no year counts from "today" there) and nothing while the user's own date
 * is in the date field, which always wins. A day that was turned down stays turned down while
 * the text still spots that same day; once the text spots another day, or none, it is forgotten.
 */
export function useSpottedDate(text: string, hasChosenDate: boolean) {
  const { isReady, today } = useWorkspaceToday();
  const [turnedDown, setTurnedDown] = useState<string | undefined>();
  const spotted = isReady ? spotDate(text, today) : undefined;
  const spottedDay = spotted === undefined ? undefined : isoDayOf(spotted.date);
  if (turnedDown !== undefined && turnedDown !== spottedDay) setTurnedDown(undefined);
  const offeredDay = hasChosenDate || spottedDay === turnedDown ? undefined : spottedDay;
  return {
    offeredDay,
    turnDown: () => {
      setTurnedDown(offeredDay);
    },
  };
}
