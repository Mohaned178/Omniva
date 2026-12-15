import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../platform/clock/clock.js';
import { AppConfig } from '../../platform/config/app-config.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { EmailForwardingOff } from './errors/email-forwarding-off.js';

const TOKEN_BYTES = 16;

/**
 * Each user's private forwarding address (GLOSSARY.md): a random name at Omniva's intake
 * domain, which is the whole of its security, so it is never guessable and never shown to
 * anyone else. Its own user's rows only (ADR 0009); only the intake's task may look one up by
 * name (ADR 0021).
 */
@Injectable()
export class ForwardingAddresses {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly config: AppConfig,
    private readonly clock: Clock,
  ) {}

  /** Whether forwarding is on: this server has a domain to receive forwarded email at. */
  get isAvailable(): boolean {
    return this.config.emailIntakeDomain !== undefined;
  }

  /** The user's address; they get one the first time they ask. */
  async forwardingAddressOf(userId: string): Promise<string> {
    const stored = await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.forwardingAddress.upsert({
        where: { userId },
        create: { userId, token: newToken(), createdAt: this.clock.now() },
        update: {},
        select: { token: true },
      }),
    );
    return this.addressOf(stored.token);
  }

  /** Replaces the user's address with a new one; the old one stops working at once. */
  async replace(userId: string): Promise<string> {
    const token = newToken();
    await this.database.$scopedTransaction({ userId }, (tx) =>
      tx.forwardingAddress.upsert({
        where: { userId },
        create: { userId, token, createdAt: this.clock.now() },
        update: { token, createdAt: this.clock.now() },
      }),
    );
    return this.addressOf(token);
  }

  /** The user whose forwarding address this is, if any; a mistyped one belongs to no one. */
  async userOf(address: string): Promise<string | undefined> {
    const token = this.tokenOf(address);
    if (token === undefined) return undefined;
    const found = await this.database.$scopedTransaction({ task: 'email-intake.find' }, (tx) =>
      tx.forwardingAddress.findUnique({ where: { token }, select: { userId: true } }),
    );
    return found?.userId;
  }

  private addressOf(token: string): string {
    return `${token}@${this.intakeDomain()}`;
  }

  /** The domain forwarded email arrives at; callers have checked that forwarding is on. */
  private intakeDomain(): string {
    const { emailIntakeDomain } = this.config;
    if (emailIntakeDomain === undefined) throw new EmailForwardingOff('Forwarding email is off.');
    return emailIntakeDomain;
  }

  /** The name before the `@`, when the address is at the intake domain. */
  private tokenOf(address: string): string | undefined {
    const [token, domain, ...rest] = address.trim().toLowerCase().split('@');
    if (token === undefined || domain !== this.config.emailIntakeDomain || rest.length > 0) {
      return undefined;
    }
    return token.length === TOKEN_BYTES * 2 ? token : undefined;
  }
}

function newToken(): string {
  return randomBytes(TOKEN_BYTES).toString('hex');
}
