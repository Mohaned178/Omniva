import { z } from 'zod';
import { ACTIVITY_ACTIONS } from '../history/record-history.js';
import {
  KeyDateAttentionItemSchema,
  MissingKeyDateItemSchema,
} from '../records/key-date-attention.js';
import { MoneyAmountSchema } from '../money/money-amount.js';
import { LifeModuleSchema } from '../records/life-module.js';
import { RecordIdSchema } from '../records/record-id.js';
import { FieldKeySchema } from '../records/type-definition.js';
import { TypeKeySchema } from '../records/type-key.js';
import { RecurringCycleSchema } from '../subscriptions/recurring-view.js';

/** A record's Key date, as the Overview points at it. */
const DatedRecordShape = {
  recordId: RecordIdSchema,
  recordTitle: z.string(),
  typeKey: TypeKeySchema,
  /** The area the record is at home in, for its tile and colour. */
  module: LifeModuleSchema,
  fieldKey: FieldKeySchema,
  /** The exact day, or the first of the month for a month-only date. */
  date: z.iso.date(),
};

/** A Task still open whose due date has passed. */
export const OverdueTaskItemSchema = z
  .object({ ...DatedRecordShape, daysOverdue: z.int().min(1) })
  .meta({ id: 'OverdueTaskItem' });
export type OverdueTaskItem = z.infer<typeof OverdueTaskItemSchema>;

/** A Document still valid whose expiry is coming up. */
export const ExpiringItemSchema = z
  .object({ ...DatedRecordShape, daysUntil: z.int().min(0) })
  .meta({ id: 'ExpiringItem' });
export type ExpiringItem = z.infer<typeof ExpiringItemSchema>;

/**
 * A Key date on the attention list, with what its record is expected to cost: the price of the
 * Obligation's cycle, null for any other date (money is expected, never paid; ADR 0003).
 */
export const OverviewKeyDateItemSchema = KeyDateAttentionItemSchema.extend({
  amount: MoneyAmountSchema.nullable(),
}).meta({ id: 'OverviewKeyDateItem' });
export type OverviewKeyDateItem = z.infer<typeof OverviewKeyDateItemSchema>;

/** What the Overview shows first: what needs the user before anything else (spec I124). */
export const OverviewAttentionSchema = z
  .object({
    upcoming: z.array(OverviewKeyDateItemSchema),
    overdueTasks: z.array(OverdueTaskItemSchema),
    expiring: z.array(ExpiringItemSchema),
    missing: z.array(MissingKeyDateItemSchema),
  })
  .meta({ id: 'OverviewAttention' });
export type OverviewAttention = z.infer<typeof OverviewAttentionSchema>;

/** The next Key date coming up in an area. */
export const AreaNextKeyDateSchema = z
  .object({ ...DatedRecordShape, daysUntil: z.int().min(0) })
  .meta({ id: 'AreaNextKeyDate' });

/** A card for an area the workspace has used (spec I27), in the user's order. */
export const AreaCardSchema = z
  .object({
    module: LifeModuleSchema,
    /** The records in use whose home the area is. */
    recordCount: z.int().min(1),
    /** Whether the user hid the card; a hidden card is kept so it can be shown again. */
    isHidden: z.boolean(),
    nextKeyDate: AreaNextKeyDateSchema.nullable(),
  })
  .meta({ id: 'AreaCard' });
export type AreaCard = z.infer<typeof AreaCardSchema>;

/** A change on the Activity Timeline, naming the record it was made to. */
export const RecentChangeSchema = z
  .object({
    recordId: RecordIdSchema,
    recordTitle: z.string(),
    action: z.enum(ACTIVITY_ACTIONS),
    /** Whether the user made it or Omniva did ("by Omniva"). */
    isAutomatic: z.boolean(),
    occurredAt: z.iso.datetime(),
  })
  .meta({ id: 'RecentChange' });
export type RecentChange = z.infer<typeof RecentChangeSchema>;

/** What the decision card asks about: a renewal coming up, an Ending commitment, an expired record. */
export const DECISION_KINDS = ['renewal', 'ending', 'expired'] as const;

/**
 * The one thing the decision card puts to the user (frontend plan, Q4), with what it needs to
 * ask: the Key date it is about, and for a renewal what a cycle costs and how it repeats.
 */
export const OverviewDecisionSchema = z
  .object({
    kind: z.enum(DECISION_KINDS),
    ...DatedRecordShape,
    /** Whole days from today; negative once the date has passed. */
    daysUntil: z.int(),
    /** What one cycle is expected to cost, when the record has a price. */
    amount: MoneyAmountSchema.nullable(),
    cycle: RecurringCycleSchema.nullable(),
  })
  .meta({ id: 'OverviewDecision' });
export type OverviewDecision = z.infer<typeof OverviewDecisionSchema>;

/** The Overview: attention first, then a card per active area, then recent changes. */
export const OverviewSchema = z
  .object({
    /** The single most pressing decision, or null; the rest of the attention list is Coming up. */
    decision: OverviewDecisionSchema.nullable(),
    attention: OverviewAttentionSchema,
    areas: z.array(AreaCardSchema),
    recentChanges: z.array(RecentChangeSchema),
  })
  .meta({ id: 'Overview' });
export type Overview = z.infer<typeof OverviewSchema>;

/** The most cards a workspace can have: one per life area. */
const MAX_AREA_CARDS = 12;

/**
 * The user's choice of which area cards show and in what order: every area they name, first
 * to last. An area left out keeps its place after the named ones.
 */
export const SetAreaCardsRequestSchema = z
  .object({
    areas: z
      .array(z.object({ module: LifeModuleSchema, isHidden: z.boolean() }))
      .max(MAX_AREA_CARDS)
      .refine((areas) => new Set(areas.map(({ module }) => module)).size === areas.length, {
        error: 'An area is named once',
      }),
  })
  .meta({ id: 'SetAreaCardsRequest' });
export type SetAreaCardsRequest = z.infer<typeof SetAreaCardsRequestSchema>;
