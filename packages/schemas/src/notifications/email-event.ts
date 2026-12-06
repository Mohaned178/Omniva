import { z } from 'zod';

/**
 * An email event as the mail provider (Mailgun) posts it to the webhook: what happened to one
 * email, signed with the webhook signing key. Only the parts Omniva reads are described; the
 * provider sends more.
 */
export const EmailEventSchema = z
  .object({
    signature: z.object({
      timestamp: z.string().regex(/^\d{1,12}$/),
      token: z.string().min(1).max(200),
      signature: z.string().regex(/^[0-9a-f]{64}$/),
    }),
    'event-data': z.looseObject({
      event: z.string().max(50),
      recipient: z.string().max(320).optional(),
      severity: z.string().max(50).optional(),
      /** The provider's own id for this event, the same when it posts the event again. */
      id: z.string().min(1).max(200).optional(),
      /** The email it is about, by its Message-ID, the same for every report about it. */
      message: z
        .looseObject({
          headers: z
            .looseObject({ 'message-id': z.string().min(1).max(998).optional() })
            .optional(),
        })
        .optional(),
    }),
  })
  .meta({ id: 'EmailEvent' });
export type EmailEvent = z.infer<typeof EmailEventSchema>;
