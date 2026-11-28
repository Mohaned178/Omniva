import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppConfig } from '../config/app-config.js';
import { IS_PROVIDER_WEBHOOK } from './provider-webhook.js';
import { UntrustedOrigin } from './untrusted-origin.js';

/** Reading never changes anything, so only these methods may come from anywhere. */
const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Cross-site request forgery protection for every /v1 endpoint: a request that changes
 * anything must come from the Omniva web app. Browsers always send Origin on such requests
 * and pages on other sites cannot forge it; the session cookie's SameSite=Lax is the second
 * layer. A provider's webhook is the one exception: no browser sends it, so it carries no
 * cookie to forge, and it proves its sender by signature.
 */
@Injectable()
export class TrustedOriginGuard implements CanActivate {
  constructor(
    private readonly config: AppConfig,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (SAFE_METHODS.has(request.method)) return true;
    if (this.isProviderWebhook(context)) return true;
    if (request.headers.origin === this.config.webOrigin) return true;
    throw new UntrustedOrigin('Requests that change data must come from the Omniva web app.');
  }

  private isProviderWebhook(context: ExecutionContext): boolean {
    return (
      this.reflector.getAllAndOverride<boolean | undefined>(IS_PROVIDER_WEBHOOK, [
        context.getHandler(),
        context.getClass(),
      ]) === true
    );
  }
}
