import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, EmailEventSchema, type EmailEvent } from '@omniva/schemas';
import { ProviderWebhook } from '../identity/provider-webhook.decorator.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { EmailEvents } from './email-events.js';

/**
 * The mail provider's webhook for what became of Omniva's emails (spec D53). Only the provider
 * calls it, from its own servers; every event must carry its signature.
 */
@ApiTags('notifications')
@Controller('email-events')
export class EmailEventsController {
  constructor(private readonly events: EmailEvents) {}

  @Post()
  @ProviderWebhook()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'receiveEmailEvent',
    summary: 'The mail provider reports an email delivered, or failed',
  })
  @ApiZodBody(EmailEventSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Taken in' })
  @ApiZodResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'Not signed by the mail provider, or signed too long ago',
    schema: ApiErrorSchema,
  })
  async receiveEmailEvent(@ZodBody(EmailEventSchema) event: EmailEvent): Promise<void> {
    await this.events.receive(event);
  }
}
