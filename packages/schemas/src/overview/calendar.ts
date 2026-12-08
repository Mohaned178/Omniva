import { z } from 'zod';
import { MoneyAmountSchema } from '../money/money-amount.js';
import { LifeModuleSchema } from '../records/life-module.js';
import { RecordIdSchema } from '../records/record-id.js';
import { FieldKeySchema } from '../records/type-definition.js';
import { TypeKeySchema } from '../records/type-key.js';

const MILLISECONDS_PER_DAY = 86_400_000;

/** The longest stretch one calendar request covers, about a year and a quarter. */
export const MAX_CALENDAR_DAYS = 400;

/** What the calendar shows between two days, which may be narrowed to a module or a Type. */
export const CalendarQuerySchema = z
  .object({
    from: z.iso.date(),
    to: z.iso.date(),
    module: LifeModuleSchema.optional(),
    typeKey: TypeKeySchema.optional(),
  })
  .refine(({ from, to }) => from <= to, { error: 'The calendar ends before it starts' })
  .refine(
    ({ from, to }) => Date.parse(to) - Date.parse(from) <= MAX_CALENDAR_DAYS * MILLISECONDS_PER_DAY,
    {
      error: `The calendar covers at most ${String(MAX_CALENDAR_DAYS)} days at a time`,
    },
  );
export type CalendarQuery = z.infer<typeof CalendarQuerySchema>;

/** One entry: an Event happening, or a Key date falling (spec I126), kept visibly apart. */
export const CalendarEntrySchema = z
  .object({
    kind: z.enum(['event', 'keyDate']),
    recordId: RecordIdSchema,
    recordTitle: z.string(),
    typeKey: TypeKeySchema,
    /** The module the record is at home in. */
    module: LifeModuleSchema,
    fieldKey: FieldKeySchema,
    date: z.iso.date(),
    precision: z.enum(['exact', 'month']),
    /** A Timed Event's start and the zone it keeps; null for any other. */
    startsAt: z.iso.datetime().nullable(),
    timeZone: z.string().nullable(),
    /** How many days before the date its reminders come; empty when it has none. */
    reminderDaysBefore: z.array(z.int().min(0)).optional(),
    /** What the record is expected to cost on this date: only a renewal with a price has one (money is expected, never paid; ADR 0003). */
    amount: MoneyAmountSchema.nullable().optional(),
  })
  .meta({ id: 'CalendarEntry' });
export type CalendarEntry = z.infer<typeof CalendarEntrySchema>;

/** The days' entries, soonest first. */
export const CalendarSchema = z
  .object({ entries: z.array(CalendarEntrySchema) })
  .meta({ id: 'Calendar' });
export type Calendar = z.infer<typeof CalendarSchema>;
