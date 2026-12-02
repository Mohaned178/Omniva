import { Controller, Get, Header, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AccountSecuritySchema,
  ApiErrorSchema,
  ChangeEmailRequestSchema,
  ChangePasswordRequestSchema,
  SecurityLogSchema,
  type AccountSecurity,
  type ChangeEmailRequest,
  type ChangePasswordRequest,
  type SecurityLogEntry,
} from '@omniva/schemas';
import type { Response } from 'express';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import type { SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { CurrentClient } from '../current-client.decorator.js';
import { CurrentUser } from '../current-user.decorator.js';
import { passOnCookies } from '../pass-on-cookies.js';
import { SecondFactorResets } from '../second-factor-reset/second-factor-resets.js';
import { SecurityLog } from '../security-log/security-log.js';
import { AccountSecurityView } from './account-security-view.js';
import { REAUTHENTICATION_FAILED } from './reauthentication-failed-response.js';
import { SignInDetails } from './sign-in-details.js';

/** How the signed-in user's sign-in is protected, and the changes they make to it. */
@ApiTags('account')
@Controller('account')
export class AccountSecurityController {
  constructor(
    private readonly view: AccountSecurityView,
    private readonly securityLog: SecurityLog,
    private readonly signInDetails: SignInDetails,
    private readonly resets: SecondFactorResets,
  ) {}

  @Get('security')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getAccountSecurity',
    summary: 'Two-factor sign-in, Passkeys and any Second-factor reset under way',
  })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'Security', schema: AccountSecuritySchema })
  async getAccountSecurity(@CurrentUser() user: SignedInUser): Promise<AccountSecurity> {
    return this.view.forUser(user.userId);
  }

  @Get('security-log')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    operationId: 'getSecurityLog',
    summary: 'The user’s own Security log, newest first',
  })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'Entries', schema: SecurityLogSchema })
  async getSecurityLog(@CurrentUser() user: SignedInUser): Promise<SecurityLogEntry[]> {
    return this.securityLog.entriesOf(user.userId);
  }

  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'changePassword',
    summary: 'Set a new password, signing every other Device out',
  })
  @ApiZodBody(ChangePasswordRequestSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Changed' })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  async changePassword(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ChangePasswordRequestSchema) body: ChangePasswordRequest,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.signInDetails.changePassword(user, body, client), response);
  }

  @Post('email')
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    operationId: 'changeEmail',
    summary: 'Move the account to a new address once a link sent to it is followed',
  })
  @ApiZodBody(ChangeEmailRequestSchema)
  @ApiResponse({ status: HttpStatus.ACCEPTED, description: 'A link is on its way' })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  async changeEmail(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ChangeEmailRequestSchema) body: ChangeEmailRequest,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.signInDetails.changeEmail(user, body, client);
  }

  @Post('second-factor-reset/cancellation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'cancelSecondFactorReset',
    summary: 'Cancel the Second-factor reset under way, from a signed-in Device',
  })
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Cancelled' })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No reset is under way',
    schema: ApiErrorSchema,
  })
  async cancelSecondFactorReset(
    @CurrentUser() user: SignedInUser,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.resets.cancel(user.userId, client.device);
  }
}
