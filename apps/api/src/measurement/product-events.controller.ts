import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, ClientProductEventSchema, type ClientProductEvent } from '@omniva/schemas';
import type { SignedInUser } from '../identity/authentication.js';
import { CurrentUser } from '../identity/current-user.decorator.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { ReportedProductEvents } from './reported-product-events.js';

/** The web app reporting what only it sees happen, for measurement (spec, Measurement). */
@ApiTags('measurement')
@Controller('product-events')
export class ProductEventsController {
  constructor(private readonly events: ReportedProductEvents) {}

  @Post()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'reportProductEvent',
    summary:
      'Report a Product event only the web app sees: the First session starting or ending, or ' +
      'the Starting point chosen. Fixed names only; nothing the user wrote',
  })
  @ApiZodBody(ClientProductEventSchema)
  @ApiNoContentResponse({ description: 'Noted' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'An event Omniva does not take from the web app',
    schema: ApiErrorSchema,
  })
  async reportProductEvent(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ClientProductEventSchema) event: ClientProductEvent,
  ): Promise<void> {
    await this.events.note(user.userId, event);
  }
}
