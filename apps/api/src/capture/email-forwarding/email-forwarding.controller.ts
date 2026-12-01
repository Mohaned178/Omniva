import { Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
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
import { ForwardingAddresses } from './forwarding-addresses.js';
import { ForwardingSenders } from './forwarding-senders.js';

const SENDER_ID_PARAM = 'senderId';

/**
 * The signed-in user's way of forwarding email into their Inbox: their private address and the
 * senders it accepts. Both are the user's own, in no workspace, like their email delivery.
 */
@ApiTags('capture')
@Controller('email-forwarding')
export class EmailForwardingController {
  constructor(
    private readonly addresses: ForwardingAddresses,
    private readonly senders: ForwardingSenders,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getEmailForwarding',
    summary: 'The signed-in user’s forwarding address and the senders it accepts',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The address and senders',
    schema: EmailForwardingSchema,
  })
  async getEmailForwarding(@CurrentUser() user: SignedInUser): Promise<EmailForwarding> {
    const [forwardingAddress, senders] = await Promise.all([
      this.addresses.of(user.userId),
      this.senders.of(user),
    ]);
    return { forwardingAddress, senders };
  }

  @Post('address')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'changeForwardingAddress',
    summary: 'Replace the forwarding address with a new one; the old one stops working at once',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The new address',
    schema: ForwardingAddressSchema,
  })
  async changeForwardingAddress(@CurrentUser() user: SignedInUser): Promise<ForwardingAddress> {
    return { forwardingAddress: await this.addresses.change(user.userId) };
  }

  @Post('senders')
  @HttpCode(HttpStatus.OK)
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
  async addForwardingSender(
    @CurrentUser() user: SignedInUser,
    @ZodBody(AddForwardingSenderRequestSchema) body: AddForwardingSenderRequest,
  ): Promise<EmailForwarding> {
    const senders = await this.senders.add(user, body.address);
    return { forwardingAddress: await this.addresses.of(user.userId), senders };
  }

  @Post('senders/verify')
  @HttpCode(HttpStatus.NO_CONTENT)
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
  async verifyForwardingSender(
    @CurrentUser() user: SignedInUser,
    @ZodBody(VerifyForwardingSenderRequestSchema) body: VerifyForwardingSenderRequest,
  ): Promise<void> {
    await this.senders.verify(user.userId, body.token);
  }

  @Delete(`senders/:${SENDER_ID_PARAM}`)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'removeForwardingSender',
    summary: 'Stop accepting mail from an address the user added',
  })
  @ApiSchemaParam(SENDER_ID_PARAM, ForwardingSenderIdSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'The address is removed' })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such sender among the user’s own',
    schema: ApiErrorSchema,
  })
  async removeForwardingSender(
    @CurrentUser() user: SignedInUser,
    @Param(SENDER_ID_PARAM) senderId: string,
  ): Promise<void> {
    await this.senders.remove(user.userId, senderId);
  }
}
