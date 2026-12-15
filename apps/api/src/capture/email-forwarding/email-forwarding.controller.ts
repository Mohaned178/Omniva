import {
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AddForwardingSenderRequestSchema,
  ApiErrorSchema,
  EmailForwardingSchema,
  ForwardingAddressSchema,
  ForwardingSenderIdSchema,
  VerifyForwardingSenderRequestSchema,
  type AddForwardingSenderRequest,
  type EmailForwarding,
  type ForwardingAddress,
  type VerifyForwardingSenderRequest,
} from '@omniva/schemas';
import type { SignedInUser } from '../../identity/authentication.js';
import { CurrentUser } from '../../identity/current-user.decorator.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { EmailForwardingOnGuard } from './email-forwarding-on.guard.js';
import { ForwardingSettings } from './forwarding-settings.js';

const SENDER_ID_PARAM = 'senderId';

/**
 * The signed-in user's way of forwarding email into their Inbox: their private address and the
 * senders it accepts. Both are the user's own, in no workspace, like their email delivery.
 */
@ApiTags('capture')
@Controller('email-forwarding')
export class EmailForwardingController {
  constructor(private readonly settings: ForwardingSettings) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @UseGuards(EmailForwardingOnGuard)
  @ApiOperation({
    operationId: 'getEmailForwarding',
    summary: 'The signed-in user’s forwarding address and the senders it accepts',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The address and senders',
    schema: EmailForwardingSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Forwarding email is off on this server',
    schema: ApiErrorSchema,
  })
  async getEmailForwarding(@CurrentUser() user: SignedInUser): Promise<EmailForwarding> {
    return this.settings.of(user);
  }

  @Post('address')
  @HttpCode(HttpStatus.OK)
  @UseGuards(EmailForwardingOnGuard)
  @ApiOperation({
    operationId: 'changeForwardingAddress',
    summary: 'Replace the forwarding address with a new one; the old one stops working at once',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The new address',
    schema: ForwardingAddressSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Forwarding email is off on this server',
    schema: ApiErrorSchema,
  })
  async changeForwardingAddress(@CurrentUser() user: SignedInUser): Promise<ForwardingAddress> {
    return this.settings.replaceAddress(user);
  }

  @Post('senders')
  @HttpCode(HttpStatus.OK)
  @UseGuards(EmailForwardingOnGuard)
  @ApiOperation({
    operationId: 'addForwardingSender',
    summary: 'Add an address to forward from; Omniva emails it a link to verify it',
  })
  @ApiZodBody(AddForwardingSenderRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The address and senders',
    schema: EmailForwardingSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many verification emails have been requested lately',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Forwarding email is off on this server',
    schema: ApiErrorSchema,
  })
  async addForwardingSender(
    @CurrentUser() user: SignedInUser,
    @ZodBody(AddForwardingSenderRequestSchema) body: AddForwardingSenderRequest,
  ): Promise<EmailForwarding> {
    return this.settings.addSender(user, body.address);
  }

  @Post('senders/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(EmailForwardingOnGuard)
  @ApiOperation({
    operationId: 'verifyForwardingSender',
    summary: 'Confirm an address with the token from the link Omniva emailed to it',
  })
  @ApiZodBody(VerifyForwardingSenderRequestSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'The address is verified' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Not a link Omniva sent this user, or it has expired',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Forwarding email is off on this server',
    schema: ApiErrorSchema,
  })
  async verifyForwardingSender(
    @CurrentUser() user: SignedInUser,
    @ZodBody(VerifyForwardingSenderRequestSchema) body: VerifyForwardingSenderRequest,
  ): Promise<void> {
    await this.settings.verifySender(user, body.token);
  }

  @Delete(`senders/:${SENDER_ID_PARAM}`)
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(EmailForwardingOnGuard)
  @ApiOperation({
    operationId: 'removeForwardingSender',
    summary: 'Stop accepting mail from an address the user added',
  })
  @ApiSchemaParam(SENDER_ID_PARAM, ForwardingSenderIdSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'The address is removed' })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'Forwarding email is off, or no such sender among the user’s own',
    schema: ApiErrorSchema,
  })
  async removeForwardingSender(
    @CurrentUser() user: SignedInUser,
    @Param(SENDER_ID_PARAM) senderId: string,
  ): Promise<void> {
    await this.settings.removeSender(user, senderId);
  }
}
