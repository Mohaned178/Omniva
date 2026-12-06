import type { NestExpressApplication } from '@nestjs/platform-express';
import type { AppConfig } from './platform/config/app-config.js';
import { ApiExceptionFilter } from './platform/http/api-exception-filter.js';

/** REST lives under /v1; changes within a version are additive only (CODING_STANDARDS §9). */
const API_VERSION_PREFIX = 'v1';

/**
 * What a form-encoded request body may hold. The mail provider posts a forwarded email without
 * attachments as a form holding its text twice over, as plain text and as HTML, and a
 * newsletter's runs to megabytes; the default of 100 kB would refuse it and lose the mail.
 * Nothing else the API takes is form-encoded.
 */
const FORM_BODY_LIMIT = '5mb';

/** HTTP set-up shared by the API process, the Seam 1 harness and the OpenAPI generator. */
export function configureApi(app: NestExpressApplication, config: AppConfig): void {
  app.setGlobalPrefix(API_VERSION_PREFIX);
  // The client's own address, past the proxies in front of the API, for limits per client.
  app.set('trust proxy', config.trustedProxyHops);
  app.useBodyParser('urlencoded', { extended: true, limit: FORM_BODY_LIMIT });
  // The web app is another origin on the same site; it sends the session cookie (spec, D3).
  app.enableCors({ origin: config.webOrigin, credentials: true });
  app.useGlobalFilters(new ApiExceptionFilter());
  app.enableShutdownHooks();
}
