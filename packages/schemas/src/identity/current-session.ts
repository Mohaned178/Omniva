import { z } from 'zod';
import { MemberRoleSchema } from '../workspaces/member-role.js';
import { SecondFactorResetWaitSchema } from './sign-in-security.js';

/** Who is signed in, and the personal workspace they land in. */
export const CurrentSessionSchema = z
  .object({
    user: z.object({ id: z.string(), email: z.email() }),
    personalWorkspace: z.object({
      id: z.string(),
      role: MemberRoleSchema,
      /** The Person record representing the user in the workspace ("Me"). */
      mePersonId: z.string(),
    }),
    /**
     * A Second-factor reset under way, announced on every Device so the user can cancel it if
     * it was not them (spec A12).
     */
    pendingSecondFactorReset: SecondFactorResetWaitSchema.nullable(),
    /**
     * Whether forwarding email into the Inbox is on. A server with no domain to receive forwarded
     * email at has it off (ADR 0023), and the web app shows no forwarding.
     */
    isEmailForwardingAvailable: z.boolean(),
  })
  .meta({ id: 'CurrentSession' });
export type CurrentSession = z.infer<typeof CurrentSessionSchema>;
