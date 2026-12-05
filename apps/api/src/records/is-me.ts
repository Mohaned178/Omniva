import type { DatabaseTransaction } from '../platform/database/database-transaction.js';

/** Whether the record is Me: a member's own Person record, standing for them in the workspace. */
export async function isMe(transaction: DatabaseTransaction, recordId: string): Promise<boolean> {
  const member = await transaction.member.findFirst({
    where: { personRecordId: recordId },
    select: { id: true },
  });
  return member !== null;
}
