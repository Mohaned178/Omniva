import { Injectable } from '@nestjs/common';
import { EmailSender, type EmailMessage } from './email-sender.js';
import { SentEmails } from './sent-emails.js';
import { SmtpEmailSender } from './smtp-email-sender.js';

/** Sends every email through the mail server and counts each one it takes, for the day's quota. */
@Injectable()
export class CountedEmailSender extends EmailSender {
  constructor(
    private readonly mailServer: SmtpEmailSender,
    private readonly sent: SentEmails,
  ) {
    super();
  }

  async send(message: EmailMessage): Promise<void> {
    await this.mailServer.send(message);
    await this.sent.noteSent();
  }
}
