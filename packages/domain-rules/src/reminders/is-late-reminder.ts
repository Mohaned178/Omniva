import type { CalendarDate } from '@omniva/domain-types';
import { isQuietAt, type NotificationTimes } from '../notifications/is-quiet-at.js';
import { instantAt } from '../timed/instant-at.js';

/** Omniva's operators are alerted to any reminder more than this late (spec, Operations). */
export const LATE_REMINDER_MINUTES = 5;
const LATE_REMINDER_MS = LATE_REMINDER_MINUTES * 60_000;
const START_OF_DAY = 0;

/** A reminder that is due, as the late check finds it. */
export interface DueReminder {
  /** The day its rule reminds on, in the workspace's time zone. */
  readonly remindOn: CalendarDate;
  /** When it was scheduled, if that is known; one scheduled during its own day is due from then. */
  readonly scheduledAt?: Date | undefined;
  /** Its delivery to the app, once it has one. */
  readonly delivery?:
    | {
        readonly deliveredAt: Date;
        /** An urgent reminder whose email has neither gone out nor been refused for good. */
        readonly owesEmail: boolean;
      }
    | undefined;
}

/**
 * Whether a reminder is late (GLOSSARY.md, Late reminder): not in the app more than five minutes
 * after it was due, or, urgent, with its email still not out after five minutes outside quiet
 * hours. Reaching the app never waits for quiet hours; an email always does.
 */
export function isLateReminder(
  { remindOn, scheduledAt, delivery }: DueReminder,
  { now, times }: { readonly now: Date; readonly times: NotificationTimes },
): boolean {
  if (delivery === undefined) {
    const dayStarts = instantAt(remindOn, { minuteOfDay: START_OF_DAY, timeZone: times.timeZone });
    const dueSince = Math.max(dayStarts.getTime(), scheduledAt?.getTime() ?? 0);
    return now.getTime() - dueSince > LATE_REMINDER_MS;
  }
  if (!delivery.owesEmail) return false;
  const lateSince = new Date(now.getTime() - LATE_REMINDER_MS);
  return (
    now.getTime() - delivery.deliveredAt.getTime() > LATE_REMINDER_MS &&
    !isQuietAt(now, times) &&
    !isQuietAt(lateSince, times)
  );
}
