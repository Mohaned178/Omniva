import { z } from 'zod';
import { MemberRoleSchema } from '../workspaces/member-role.js';
import { SecondFactorResetWaitSchema } from './account-security.js';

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
  })
  .meta({ id: 'CurrentSession' });
export type CurrentSession = z.infer<typeof CurrentSessionSchema>;
