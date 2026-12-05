import { Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  ReauthenticationSchema,
  RecoveryCodesSchema,
  TwoFactorConfirmationSchema,
  TwoFactorSetupSchema,
  type Reauthentication,
  type RecoveryCodes,
  type TwoFactorConfirmation,
  type TwoFactorSetup,
} from '@omniva/schemas';
import type { Response } from 'express';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import type { SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { CurrentClient } from '../current-client.decorator.js';
import { CurrentUser } from '../current-user.decorator.js';
import { passOnCookies } from '../pass-on-cookies.js';
import { TwoFactorSettings } from './two-factor-settings.js';
import { REAUTHENTICATION_FAILED } from './reauthentication-failed-response.js';

const WRONG_STATE = {
  status: HttpStatus.CONFLICT,
  description: 'Two-factor sign-in is already on, or not on',
  schema: ApiErrorSchema,
} as const;

/** Turning two-factor sign-in on and off, and renewing Recovery codes. */
@ApiTags('security')
@Controller('security/two-factor')
export class TwoFactorController {
  constructor(private readonly twoFactor: TwoFactorSettings) {}

  @Post('setup')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'setUpTwoFactor',
    summary: 'A key for an authenticator app, and Recovery codes, to confirm with a code',
  })
  @ApiZodBody(ReauthenticationSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'Setup', schema: TwoFactorSetupSchema })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  @ApiZodResponse(WRONG_STATE)
  async setUpTwoFactor(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ReauthenticationSchema) proof: Reauthentication,
    @CurrentClient() client: ClientContext,
  ): Promise<TwoFactorSetup> {
    return this.twoFactor.setUp(user, proof, client);
  }

  @Post('confirmation')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'confirmTwoFactor',
    summary: 'Turn two-factor sign-in on with a code from the app just set up',
  })
  @ApiZodBody(TwoFactorConfirmationSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Two-factor sign-in is on' })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The code does not match the app',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse(WRONG_STATE)
  async confirmTwoFactor(
    @CurrentUser() user: SignedInUser,
    @ZodBody(TwoFactorConfirmationSchema) { code }: TwoFactorConfirmation,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.twoFactor.confirm(user, code, client), response);
  }

  @Post('recovery-codes')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'renewRecoveryCodes',
    summary: 'New Recovery codes; the old ones stop working',
  })
  @ApiZodBody(ReauthenticationSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'Codes', schema: RecoveryCodesSchema })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  @ApiZodResponse(WRONG_STATE)
  async renewRecoveryCodes(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ReauthenticationSchema) proof: Reauthentication,
    @CurrentClient() client: ClientContext,
  ): Promise<RecoveryCodes> {
    return this.twoFactor.renewRecoveryCodes(user, proof, client);
  }

  @Post('turn-off')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'turnOffTwoFactor', summary: 'Turn two-factor sign-in off' })
  @ApiZodBody(ReauthenticationSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Two-factor sign-in is off' })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  @ApiZodResponse(WRONG_STATE)
  async turnOffTwoFactor(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ReauthenticationSchema) proof: Reauthentication,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.twoFactor.turnOff(user, proof, client), response);
  }
}
