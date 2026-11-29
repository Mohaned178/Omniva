import type { TypeDefinition } from '@omniva/schemas';
import { DAY_BEFORE_REMINDER_DAYS } from '../reminder-leads.js';

const TASK: TypeDefinition = {
  key: 'task',
  block: 'task',
  homeModule: 'productivity',
  fields: [
    { key: 'details', kind: 'text' },
    { key: 'dueOn', kind: 'date' },
  ],
  keyDateFields: ['dueOn'],
  recurringKeyDateField: 'dueOn',
  defaultReminderRules: [{ keyDateField: 'dueOn', daysBefore: DAY_BEFORE_REMINDER_DAYS }],
  dateOrder: [],
};

/** Productivity (light): the built-in Types whose home it is (ADR 0007). */
export const PRODUCTIVITY_PACK: readonly TypeDefinition[] = [TASK];
