import type { Prisma } from '../../generated/prisma/client.js';

/** What a Link or a connection suggestion needs to name a record. */
export const LINKED_RECORD_SELECT = {
  id: true,
  title: true,
  typeKey: true,
} as const satisfies Prisma.RecordSelect;
