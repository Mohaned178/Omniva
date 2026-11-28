import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { createTransport, type Transporter } from 'nodemailer';
import { AppConfig } from '../config/app-config.js';
import { EmailRefused } from './email-refused.js';
import { EmailSender, type EmailMessage } from './email-sender.js';

/**
 * How long a send may wait on the mail server. A reminder is sent inside the transaction that
 * records it (ADR 0012), so a send must end, in success or failure, well before that
 * transaction's own time limit.
 */
const CONNECTION_TIMEOUT_MS = 10_000;
const GREETING_TIMEOUT_MS = 10_000;
const SOCKET_TIMEOUT_MS = 20_000;
/** SMTP replies from 500 up are permanent: the server will not take this message. */
const FIRST_PERMANENT_REPLY = 500;
const LAST_REPLY = 599;

/** Sends email over SMTP, which is how Mailpit receives it. */
@Injectable()
export class SmtpEmailSender extends EmailSender implements OnModuleDestroy {
  private readonly transport: Transporter;

  constructor(private readonly config: AppConfig) {
    super();
    this.transport = createTransport({
      url: config.smtpUrl,
      connectionTimeout: CONNECTION_TIMEOUT_MS,
      greetingTimeout: GREETING_TIMEOUT_MS,
      socketTimeout: SOCKET_TIMEOUT_MS,
    });
  }

  async send(message: EmailMessage): Promise<void> {
    try {
      await this.transport.sendMail({ from: this.config.mailFrom, ...message });
    } catch (error) {
      if (isPermanentRefusal(error)) throw new EmailRefused('The mail server refused the message');
      throw error;
    }
  }

  onModuleDestroy(): void {
    this.transport.close();
  }
}

/** Nodemailer puts the server's SMTP reply code on the error it rejects with. */
function isPermanentRefusal(error: unknown): boolean {
  if (typeof error !== 'object' || error === null || !('responseCode' in error)) return false;
  const { responseCode } = error;
  return (
    typeof responseCode === 'number' &&
    responseCode >= FIRST_PERMANENT_REPLY &&
    responseCode <= LAST_REPLY
  );
}
