import { Module } from '@nestjs/common';
import { SecurityEmailHandler } from './security-email/security-email-handler.js';
import { UserEmailAddresses } from './user-email-addresses.js';
import { VerificationEmailHandler } from './verification-email/verification-email-handler.js';

/**
 * Identity & Access, worker side: sends verification emails and the emails about a user's
 * sign-in, and knows where to reach users.
 */
@Module({
  providers: [UserEmailAddresses, VerificationEmailHandler, SecurityEmailHandler],
  exports: [UserEmailAddresses],
})
export class IdentityWorkerModule {}
