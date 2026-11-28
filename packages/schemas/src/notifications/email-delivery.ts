import { z } from 'zod';

/**
 * Why emails to the user's address are not getting through (GLOSSARY.md, Delivery problem):
 * the mail server refused the address, or the mail provider reported an email bounced.
 */
export const DeliveryProblemKindSchema = z.enum(['refused', 'bounced']);
export type DeliveryProblemKind = z.infer<typeof DeliveryProblemKindSchema>;

/** Whether Omniva's emails reach the signed-in user's address (spec D53). */
export const EmailDeliverySchema = z
  .object({
    address: z.email(),
    problem: z
      .object({
        kind: DeliveryProblemKindSchema,
        /** When the first email in the run of failures failed. */
        since: z.iso.datetime(),
      })
      .nullable()
      .describe('Null while emails to the address are getting through'),
  })
  .meta({ id: 'EmailDelivery' });
export type EmailDelivery = z.infer<typeof EmailDeliverySchema>;

/**
 * What happened to a test notification (spec D51): sent to the mail server, refused by it for
 * good, or not sent for now because the mail service could not take it.
 */
export const TestNotificationResultSchema = z
  .object({
    sentTo: z.email(),
    outcome: z.enum(['sent', 'refused', 'failed']),
  })
  .meta({ id: 'TestNotificationResult' });
export type TestNotificationResult = z.infer<typeof TestNotificationResultSchema>;
