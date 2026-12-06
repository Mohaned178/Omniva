import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { MemberRole } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { Clock } from '../platform/clock/clock.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { ProductEvents } from '../platform/measurement/product-events.js';
import { PersonRecords } from '../records/person-records.js';

export interface PersonalMembership {
  readonly workspaceId: string;
  readonly role: MemberRole;
  readonly mePersonId: string;
}

/** Every user has exactly one personal workspace, which they own (GLOSSARY.md). */
@Injectable()
export class PersonalWorkspaces {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly personRecords: PersonRecords,
    private readonly clock: Clock,
    private readonly productEvents: ProductEvents,
  ) {}

  /**
   * Creates the user's personal workspace, their Owner membership and their Me record in one
   * transaction, and notes the sign-up (GLOSSARY.md, Product event). Safe to call again: a user
   * who already has one keeps it, and the sign-up is noted once, so a provisioning step that
   * failed can simply be retried.
   */
  async provisionFor(userId: string): Promise<void> {
    if (!(await this.membershipOf(userId))) await this.createFor(userId);
    // Its own transaction, as the user: the workspace's acts for Omniva, and a Product event is
    // noted only by the user it is about. Noted once, it is safe to note again on a retry.
    await this.database.$scopedTransaction({ userId }, (transaction) =>
      this.productEvents.note(transaction, {
        name: 'signed-up',
        userId,
        once: [userId],
      }),
    );
  }

  private async createFor(userId: string): Promise<void> {
    // The id is chosen first so the transaction can be scoped to the new workspace (ADR 0009).
    // Omniva acts here, not the user: they become a member only as the transaction ends.
    const workspaceId = randomUUID();
    try {
      await this.database.$scopedTransaction({ workspaceId }, async (transaction) => {
        await transaction.workspace.create({
          // Its start comes from the clock, so the digest's first day follows the same time as the rest.
          data: {
            id: workspaceId,
            kind: 'personal',
            personalOwnerUserId: userId,
            createdAt: this.clock.now(),
          },
        });
        const mePersonId = await this.personRecords.createMe(transaction, workspaceId);
        await transaction.member.create({
          data: { workspaceId, userId, role: 'owner', personRecordId: mePersonId },
        });
      });
    } catch (error) {
      // Two provisioning attempts raced and the other one won: the workspace exists.
      if (await this.membershipOf(userId)) return;
      throw error;
    }
  }

  /**
   * The user's access to their personal workspace, for Omniva's own work on their behalf where
   * no request has passed the workspace gate, such as an email forwarded to them.
   */
  async accessOf(userId: string): Promise<WorkspaceAccess | undefined> {
    const membership = await this.membershipOf(userId);
    if (!membership) return undefined;
    return { workspaceId: membership.workspaceId, userId, role: membership.role };
  }

  /** The user's membership of their personal workspace, if it exists yet. */
  async membershipOf(userId: string): Promise<PersonalMembership | undefined> {
    const member = await this.database.$scopedTransaction({ userId }, (transaction) =>
      transaction.member.findFirst({
        where: { userId, workspace: { personalOwnerUserId: userId } },
        select: { workspaceId: true, role: true, personRecordId: true },
      }),
    );
    if (!member) return undefined;
    return {
      workspaceId: member.workspaceId,
      role: member.role,
      mePersonId: member.personRecordId,
    };
  }
}
