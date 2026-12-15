import type { TypeDefinition } from '@omniva/schemas';
import { DAY_BEFORE_REMINDER_DAYS } from '../reminder-leads.js';

/** The Type every Task is. */
export const TASK_TYPE_KEY = 'task';

/** The Task field holding when it is due, its one Key date. */
export const TASK_DUE_FIELD = 'dueOn';

const TASK: TypeDefinition = {
  key: TASK_TYPE_KEY,
  block: 'task',
  homeModule: 'productivity',
  fields: [
    { key: 'details', kind: 'text' },
    { key: TASK_DUE_FIELD, kind: 'date' },
  ],
  keyDateFields: [TASK_DUE_FIELD],
  recurringKeyDateField: TASK_DUE_FIELD,
  defaultReminderRules: [{ keyDateField: TASK_DUE_FIELD, daysBefore: DAY_BEFORE_REMINDER_DAYS }],
  dateOrder: [],
};

/** Productivity (light): the built-in Types whose home it is (ADR 0007). */
export const PRODUCTIVITY_PACK: readonly TypeDefinition[] = [TASK];
