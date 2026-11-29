import type { Block } from '@omniva/domain-types';

/** The building blocks whose Key date may repeat (GLOSSARY.md, Recurrence). */
export const RECURRING_BLOCKS: readonly Block[] = ['obligation', 'task', 'event'];
