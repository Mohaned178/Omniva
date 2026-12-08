import { z } from 'zod';

/** The token from the link in the verification email. */
export const EmailVerificationRequestSchema = z
  .object({ token: z.string().min(1) })
  .meta({ id: 'EmailVerificationRequest' });
export type EmailVerificationRequest = z.infer<typeof EmailVerificationRequestSchema>;

/** Asks for the verification link again; the answer is the same for any address. */
export const EmailVerificationResendSchema = z
  .object({ email: z.email() })
  .meta({ id: 'EmailVerificationResend' });
export type EmailVerificationResend = z.infer<typeof EmailVerificationResendSchema>;
