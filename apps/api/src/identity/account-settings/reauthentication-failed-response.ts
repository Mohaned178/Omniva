import { HttpStatus } from '@nestjs/common';
import { ApiErrorSchema } from '@omniva/schemas';

/** The documented answer when a change's Re-authentication is refused (ReauthenticationFailed). */
export const REAUTHENTICATION_FAILED = {
  status: HttpStatus.FORBIDDEN,
  description: 'The password, or the Second factor, is not right',
  schema: ApiErrorSchema,
} as const;
