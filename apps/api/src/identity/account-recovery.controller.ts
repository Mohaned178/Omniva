import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  PasswordResetRequestSchema,
  PasswordResetSchema,
  SecondFactorResetLinkSchema,
  SecondFactorResetWaitSchema,
  type PasswordReset,
  type PasswordResetRequest,
  type SecondFactorResetLink,
  type SecondFactorResetWait,
} from '@omniva/schemas';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import type { ClientContext } from './client-context.js';
import { CurrentClient } from './current-client.decorator.js';
import { SignInNotStarted } from './errors/sign-in-not-started.js';
import { PasswordRecovery } from './password-recovery.js';
import { PendingSignIns } from './pending-sign-ins.js';
import { Public } from './public.decorator.js';
import { SecondFactorResets } from './second-factor-reset/second-factor-resets.js';
import { SignInLimits } from './sign-in-limits.js';

/** Getting back in without a session: a forgotten password, or a lost Second factor. */
@ApiTags('auth')
@Controller('auth')
export class AccountRecoveryController {
  constructor(
    private readonly passwords: PasswordRecovery,
    private readonly pendingSignIns: PendingSignIns,
    private readonly resets: SecondFactorResets,
    private readonly limits: SignInLimits,
  ) {}

  @Public()
  @Post('password-reset-request')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({ operationId: 'requestPasswordReset', summary: 'Email a password-reset link' })
  @ApiZodBody(PasswordResetRequestSchema)
  @ApiResponse({
    status: HttpStatus.ACCEPTED,
    description: 'A link is on its way if the address has an account',
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many requests from this internet address lately',
    schema: ApiErrorSchema,
  })
  async requestPasswordReset(
    @ZodBody(PasswordResetRequestSchema) body: PasswordResetRequest,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.passwords.requestReset(body, client);
  }

  @Public()
  @Post('password-reset')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'resetPassword',
    summary: 'Choose a new password with the emailed link, signing every Device out',
  })
  @ApiZodBody(PasswordResetSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'The password is reset' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The link is not genuine, was used already or has expired',
    schema: ApiErrorSchema,
  })
  async resetPassword(@ZodBody(PasswordResetSchema) body: PasswordReset): Promise<void> {
    await this.passwords.reset(body);
  }

  @Public()
  @Post('second-factor-reset-request')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    operationId: 'requestSecondFactorReset',
    summary: 'After the password, email a link that starts a Second-factor reset',
  })
  @ApiResponse({ status: HttpStatus.ACCEPTED, description: 'The link is on its way' })
  @ApiZodResponse({
    status: HttpStatus.UNAUTHORIZED,
    description: 'The password was not given on this browser first',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.TOO_MANY_REQUESTS,
    description: 'Too many requests from this internet address lately',
    schema: ApiErrorSchema,
  })
  async requestSecondFactorReset(@CurrentClient() client: ClientContext): Promise<void> {
    await this.limits.admitResetRequest(client);
    const userId = this.pendingSignIns.userOf(client.headers);
    if (userId === undefined) throw new SignInNotStarted('Give your password first.');
    await this.resets.request(userId);
  }

  @Public()
  @Post('second-factor-reset/confirmation')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'confirmSecondFactorReset',
    summary: 'Start the 72-hour wait with the emailed link',
  })
  @ApiZodBody(SecondFactorResetLinkSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'When two-factor sign-in will be turned off',
    schema: SecondFactorResetWaitSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The link is not genuine, was used already or has expired',
    schema: ApiErrorSchema,
  })
  async confirmSecondFactorReset(
    @ZodBody(SecondFactorResetLinkSchema) { token }: SecondFactorResetLink,
  ): Promise<SecondFactorResetWait> {
    return this.resets.confirm(token);
  }

  @Public()
  @Post('second-factor-reset/cancellation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'cancelSecondFactorResetByLink',
    summary: 'Cancel a Second-factor reset with the link in its announcement',
  })
  @ApiZodBody(SecondFactorResetLinkSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Cancelled' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The link is not genuine, or the reset is over',
    schema: ApiErrorSchema,
  })
  async cancelSecondFactorResetByLink(
    @ZodBody(SecondFactorResetLinkSchema) { token }: SecondFactorResetLink,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.resets.cancelByLink(token, client.device);
  }
}
