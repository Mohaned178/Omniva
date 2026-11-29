import { Module, type OnModuleInit } from '@nestjs/common';
import type { TypeDefinition } from '@omniva/schemas';
import { RecordsModule } from '../../../src/records/records.module.js';
import { TypeCatalog } from '../../../src/records/type-catalog.js';

/** Thirty days before a renewal: the Type packs ticket's default for annual renewals. */
const RENEWAL_REMINDER_DAYS = 30;
const PASSPORT_REMINDER_DAYS = 180;
const BIRTHDAY_REMINDER_DAYS = 7;

/** A subscription: an Obligation whose next renewal repeats by its cycle. */
export const STAND_IN_SUBSCRIPTION: TypeDefinition = {
  key: 'stand_in_subscription',
  block: 'obligation',
  homeModule: 'subscriptions',
  fields: [
    { key: 'startedOn', kind: 'date' },
    { key: 'renewsOn', kind: 'date' },
  ],
  keyDateFields: ['renewsOn'],
  recurringKeyDateField: 'renewsOn',
  defaultReminderRules: [{ keyDateField: 'renewsOn', daysBefore: RENEWAL_REMINDER_DAYS }],
  dateOrder: [],
};

/** A passport: a Document that expires and needs the user to renew it. */
export const STAND_IN_PASSPORT: TypeDefinition = {
  key: 'stand_in_passport',
  block: 'document',
  homeModule: 'documents',
  fields: [
    { key: 'issuedOn', kind: 'date' },
    { key: 'expiresOn', kind: 'date' },
  ],
  keyDateFields: ['expiresOn'],
  expiryKeyDateField: 'expiresOn',
  defaultReminderRules: [{ keyDateField: 'expiresOn', daysBefore: PASSPORT_REMINDER_DAYS }],
  dateOrder: [{ earlier: 'issuedOn', later: 'expiresOn' }],
};

/** An Event that may repeat, all day (a birthday) or at a time in its own zone (a class). */
export const STAND_IN_EVENT: TypeDefinition = {
  key: 'stand_in_event',
  block: 'event',
  homeModule: 'social',
  fields: [{ key: 'startsAt', kind: 'datetime' }],
  keyDateFields: ['startsAt'],
  recurringKeyDateField: 'startsAt',
  defaultReminderRules: [{ keyDateField: 'startsAt', daysBefore: BIRTHDAY_REMINDER_DAYS }],
  dateOrder: [],
};

/** A Task that may repeat, such as servicing the car every year. */
export const STAND_IN_TASK: TypeDefinition = {
  key: 'stand_in_task',
  block: 'task',
  homeModule: 'productivity',
  fields: [{ key: 'dueOn', kind: 'date' }],
  keyDateFields: ['dueOn'],
  recurringKeyDateField: 'dueOn',
  defaultReminderRules: [],
  dateOrder: [],
};

/**
 * Stand-ins for the Types the built-in Type packs ticket adds (an Obligation, a Document, an
 * Event and a Task), so recurrence, auto-roll and expiry are tested now on each block they work
 * on. Mounted only in the test harness, as GateProbeModule is for endpoints.
 */
@Module({ imports: [RecordsModule] })
export class StandInTypesModule implements OnModuleInit {
  constructor(private readonly types: TypeCatalog) {}

  onModuleInit(): void {
    this.types.registerBuiltIn([
      STAND_IN_SUBSCRIPTION,
      STAND_IN_PASSPORT,
      STAND_IN_EVENT,
      STAND_IN_TASK,
    ]);
  }
}
