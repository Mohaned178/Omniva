import { randomUUID } from 'node:crypto';
import { signedInboundEmail, type InboundEmail } from './inbound-email.js';
import type { OmnivaHarness } from './omniva-harness.js';
import { currentSessionOf, signedInUser } from './users.js';
import type { Visitor } from './visitor.js';

export const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

/** A user who forwards email: their own address, from the signed-in account. */
export interface Forwarder {
  readonly visitor: Visitor;
  readonly email: string;
  readonly workspaceId: string;
  readonly address: string;
}

/** An address at another mailbox, such as the user's work one, that no one has used before. */
export function aNewMailbox(): string {
  return `colleague-${randomUUID()}@work.example.test`;
}

/** The token in the link Omniva emailed to the address, as the web page would read it. */
export async function linkTokenSentTo(omniva: OmnivaHarness, address: string): Promise<string> {
  const { text } = await omniva.mail.waitForMessageTo(address);
  const token = /\/verify-sender\?token=(\S+)/.exec(text)?.[1];
  if (!token) throw new Error('The email held no verification link');
  return token;
}

/** A new user, with their forwarding address, and the clock back at the start. */
export async function newForwarder(omniva: OmnivaHarness): Promise<Forwarder> {
  omniva.clock.setTo(HARNESS_START);
  const visitor = await signedInUser(omniva);
  const session = await currentSessionOf(visitor);
  const { data } = await visitor.api.GET('/v1/email-forwarding');
  if (!data?.forwardingAddress) throw new Error('The user has no forwarding address');
  return {
    visitor,
    email: session.user.email,
    workspaceId: session.personalWorkspace.id,
    address: data.forwardingAddress,
  };
}

/** What is waiting in the user's Inbox, newest first. */
export async function inboxOf({ visitor, workspaceId }: Forwarder) {
  const { data } = await visitor.api.GET('/v1/workspaces/{workspaceId}/captures', {
    params: { path: { workspaceId } },
  });
  return data?.captures ?? [];
}

export interface Signature {
  readonly key?: string;
  readonly signedAt?: Date;
}

/** Posts the email to the webhook as the provider would, signed now unless told otherwise. */
export function arrives(
  omniva: OmnivaHarness,
  forwarder: Forwarder,
  email: Omit<InboundEmail, 'to'> & { readonly to?: string },
  signature: Signature = {},
): Promise<Response> {
  return omniva.postInboundEmail(
    signedInboundEmail(
      { ...email, to: email.to ?? forwarder.address },
      { signedAt: omniva.clock.now(), ...signature },
    ),
  );
}

/** Adds an address to forward from and follows the link Omniva emails to it. */
export async function verifiedSender(omniva: OmnivaHarness, forwarder: Forwarder): Promise<string> {
  const work = aNewMailbox();
  await forwarder.visitor.api.POST('/v1/email-forwarding/senders', { body: { address: work } });
  const token = await linkTokenSentTo(omniva, work);
  await forwarder.visitor.api.POST('/v1/email-forwarding/senders/verify', { body: { token } });
  return work;
}
