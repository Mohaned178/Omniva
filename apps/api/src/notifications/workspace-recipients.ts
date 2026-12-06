import { Injectable } from '@nestjs/common';
import { UserEmailAddresses } from '../identity/user-email-addresses.js';
import { WorkspaceMembers } from '../workspaces/workspace-members.js';
import type { UserAddress } from './user-address.js';

/** Where Omniva's emails for a workspace go: each member's verified address. */
@Injectable()
export class WorkspaceRecipients {
  constructor(
    private readonly members: WorkspaceMembers,
    private readonly addresses: UserEmailAddresses,
  ) {}

  async of(workspaceId: string): Promise<readonly UserAddress[]> {
    const recipients: UserAddress[] = [];
    for (const userId of await this.members.userIdsOf(workspaceId)) {
      const address = await this.addresses.addressOf(userId);
      if (address !== undefined) recipients.push({ userId, address });
    }
    return recipients;
  }
}
