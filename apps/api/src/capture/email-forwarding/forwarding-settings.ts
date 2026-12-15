import { Injectable } from '@nestjs/common';
import type { EmailForwarding, ForwardingAddress } from '@omniva/schemas';
import type { SignedInUser } from '../../identity/authentication.js';
import { ForwardingAddresses } from './forwarding-addresses.js';
import { ForwardingSenders } from './forwarding-senders.js';

/**
 * How a user sets up forwarding email into their Inbox: their forwarding address and the
 * senders it accepts (spec F71, F74). Both are the user's own, in no workspace.
 */
@Injectable()
export class ForwardingSettings {
  constructor(
    private readonly addresses: ForwardingAddresses,
    private readonly senders: ForwardingSenders,
  ) {}

  /**
   * The user's address, made the first time they ask, and the senders it accepts; or, where
   * forwarding is off, only the fact that it is.
   */
  async of(user: SignedInUser): Promise<EmailForwarding> {
    if (!this.addresses.isAvailable) {
      return { isAvailable: false, forwardingAddress: null, senders: [] };
    }
    const [forwardingAddress, senders] = await Promise.all([
      this.addresses.forwardingAddressOf(user.userId),
      this.senders.sendersOf(user),
    ]);
    return { isAvailable: true, forwardingAddress, senders };
  }

  /** A new address in place of the old one, which stops working at once. */
  async replaceAddress(user: SignedInUser): Promise<ForwardingAddress> {
    return { forwardingAddress: await this.addresses.replace(user.userId) };
  }

  async addSender(user: SignedInUser, address: string): Promise<EmailForwarding> {
    const senders = await this.senders.add(user, address);
    return {
      isAvailable: true,
      forwardingAddress: await this.addresses.forwardingAddressOf(user.userId),
      senders,
    };
  }

  async verifySender(user: SignedInUser, token: string): Promise<void> {
    await this.senders.verify(user.userId, token);
  }

  async removeSender(user: SignedInUser, senderId: string): Promise<void> {
    await this.senders.remove(user.userId, senderId);
  }
}
