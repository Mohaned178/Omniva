import { createHmac } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { AppConfig } from '../platform/config/app-config.js';
import { OmnivaCookie } from './omniva-cookies.js';

/** A browser stays known for a year after it last signed in. */
const KNOWN_DEVICE_SECONDS = 365 * 24 * 60 * 60;
const KNOWN_DEVICE_COOKIE = new OmnivaCookie('known_device', KNOWN_DEVICE_SECONDS);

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
    return KNOWN_DEVICE_COOKIE.valueIn(headers) === this.markFor(userId);
  }

  /** The Set-Cookie header that makes this browser known for the user. */
  rememberCookie(userId: string): string {
    return KNOWN_DEVICE_COOKIE.setHeader(this.markFor(userId), this.config);
  }

  private markFor(userId: string): string {
    return createHmac('sha256', this.config.authSecret)
      .update(`known-device:${userId}`)
      .digest('base64url');
  }
}
