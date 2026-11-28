import { applyDecorators, SetMetadata } from '@nestjs/common';
import { IS_PROVIDER_WEBHOOK } from '../platform/http/provider-webhook.js';
import { Public } from './public.decorator.js';

/**
 * An endpoint only a service provider calls, from its own servers: it needs no session and no
 * web-app Origin, and must verify the provider's signature on every request itself.
 */
export function ProviderWebhook(): MethodDecorator & ClassDecorator {
  return applyDecorators(Public(), SetMetadata(IS_PROVIDER_WEBHOOK, true));
}
