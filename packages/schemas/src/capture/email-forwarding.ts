import { z } from 'zod';

const MAX_ADDRESS_LENGTH = 320;
/** What a verification link carries: a random token, far longer than anyone could guess. */
const MIN_VERIFICATION_TOKEN_LENGTH = 20;
const MAX_VERIFICATION_TOKEN_LENGTH = 200;

export const ForwardingSenderIdSchema = z.uuid().meta({ id: 'ForwardingSenderId' });

/** An email address, which mailboxes read without regard to case. */
const SenderAddressSchema = z.email().max(MAX_ADDRESS_LENGTH);

/**
 * Where a sender stands: the address the user signs in with (always accepted), an address they
 * added and confirmed, or one still waiting for its link to be followed.
 */
const ForwardingSenderStatusSchema = z.enum(['sign-in', 'verified', 'pending']);

export const ForwardingSenderSchema = z
  .object({
    /** Null for the address the user signs in with, which cannot be removed. */
    id: ForwardingSenderIdSchema.nullable(),
    address: z.email(),
    status: ForwardingSenderStatusSchema,
  })
  .meta({ id: 'ForwardingSender' });
export type ForwardingSender = z.infer<typeof ForwardingSenderSchema>;

/**
 * The user's private forwarding address and the senders whose mail it accepts. Where the server
 * has no domain to receive forwarded email at, forwarding is off (ADR 0023): `isAvailable` is
 * false, and there is no address and no sender.
 */
export const EmailForwardingSchema = z
  .object({
    isAvailable: z.boolean(),
    forwardingAddress: z.email().nullable(),
    senders: z.array(ForwardingSenderSchema),
  })
  .meta({ id: 'EmailForwarding' });
export type EmailForwarding = z.infer<typeof EmailForwardingSchema>;

/** The user's forwarding address alone, as it is after they change it. */
export const ForwardingAddressSchema = z
  .object({ forwardingAddress: z.email() })
  .meta({ id: 'ForwardingAddress' });
export type ForwardingAddress = z.infer<typeof ForwardingAddressSchema>;

export const AddForwardingSenderRequestSchema = z
  .object({ address: SenderAddressSchema })
  .meta({ id: 'AddForwardingSenderRequest' });
export type AddForwardingSenderRequest = z.infer<typeof AddForwardingSenderRequestSchema>;

/** The token from the link Omniva emailed to the address being verified. */
export const VerifyForwardingSenderRequestSchema = z
  .object({
    token: z.string().min(MIN_VERIFICATION_TOKEN_LENGTH).max(MAX_VERIFICATION_TOKEN_LENGTH),
  })
  .meta({ id: 'VerifyForwardingSenderRequest' });
export type VerifyForwardingSenderRequest = z.infer<typeof VerifyForwardingSenderRequestSchema>;

/**
 * A forwarded email as the mail provider (Mailgun) posts it to its route's URL: multipart when
 * it has attachments, a plain form when it has none. The signature fields sit beside the
 * message's own, and the provider sends many more than the ones Omniva reads.
 */
export const InboundEmailSchema = z
  .looseObject({
    timestamp: z.string().regex(/^\d{1,12}$/),
    token: z.string().min(1).max(200),
    signature: z.string().regex(/^[0-9a-f]{64}$/),
    /** The address the email was sent to: the user's forwarding address. */
    recipient: z.string().max(MAX_ADDRESS_LENGTH),
    /** The address that sent it to Omniva, as the mail servers saw it. */
    sender: z.string().max(MAX_ADDRESS_LENGTH),
    subject: z.string().optional(),
    'body-plain': z.string().optional(),
    'Message-Id': z.string().optional(),
    /** Every header, as JSON text: a list of `[name, value]` pairs. */
    'message-headers': z.string().optional(),
  })
  .meta({ id: 'InboundEmail' });
export type InboundEmail = z.infer<typeof InboundEmailSchema>;
