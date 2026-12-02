import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';

const KNOWN_DEVICE_COOKIE = 'omniva.known_device';
/** A browser stays known for a year after it last signed in. */
const KNOWN_DEVICE_SECONDS = 365 * 24 * 60 * 60;
const COOKIE_PATTERN = /(?:^|;\s*)omniva\.known_device=([^;]+)/;

/**
 * Recognises a browser that has signed in to an account before, so that only a sign-in from a
 * Device new to the account is announced by email (spec A15). The browser keeps a cookie only
 * Omniva can make: a keyed hash of the user's id, which names no one to anyone else.
 */
@Injectable()
export class KnownDevices {
  constructor(private readonly config: AppConfig) {}

  /** Whether the request comes from a browser that has signed in as this user before. */
  isKnown(headers: Headers, userId: string): boolean {
    const presented = COOKIE_PATTERN.exec(headers.get('cookie') ?? '')?.[1];
    return presented === this.markFor(userId);
  }

  /** The Set-Cookie header that makes this browser known for the user. */
  rememberCookie(userId: string): string {
    const attributes = [
      `${KNOWN_DEVICE_COOKIE}=${this.markFor(userId)}`,
      'Path=/',
      `Max-Age=${String(KNOWN_DEVICE_SECONDS)}`,
      'HttpOnly',
      'SameSite=Lax',
    ];
    if (new URL(this.config.apiPublicUrl).protocol === 'https:') attributes.push('Secure');
    if (this.config.cookieDomain !== undefined) {
      attributes.push(`Domain=${this.config.cookieDomain}`);
    }
    return attributes.join('; ');
  }

  private markFor(userId: string): string {
    return createHmac('sha256', this.config.authSecret)
      .update(`known-device:${userId}`)
      .digest('base64url');
  }
}
