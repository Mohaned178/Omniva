import { type CanActivate, Injectable } from '@nestjs/common';
import { AppConfig } from '../../platform/config/app-config.js';
import { EmailForwardingOff } from './errors/email-forwarding-off.js';

/**
 * Answers 404 wherever forwarding is off, before anything else of the request is read: with no
 * intake domain there is no address for the mail provider or a user to use.
 */
@Injectable()
export class EmailForwardingOnGuard implements CanActivate {
  constructor(private readonly config: AppConfig) {}

  canActivate(): boolean {
    if (this.config.emailIntakeDomain === undefined) {
      throw new EmailForwardingOff('Forwarding email is not set up on this server.');
    }
    return true;
  }
}
