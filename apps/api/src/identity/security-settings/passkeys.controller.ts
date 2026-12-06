import { Controller, Delete, HttpCode, HttpStatus, Param, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  AddPasskeyRequestSchema,
  ApiErrorSchema,
  PasskeyIdSchema,
  PasskeySchema,
  ReauthenticationSchema,
  WebAuthnDataSchema,
  type AddPasskeyRequest,
  type Passkey,
  type Reauthentication,
  type WebAuthnData,
} from '@omniva/schemas';
import type { Response } from 'express';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import type { SignedInUser } from '../authentication.js';
import type { ClientContext } from '../client-context.js';
import { CurrentClient } from '../current-client.decorator.js';
import { CurrentUser } from '../current-user.decorator.js';
import { passOnCookies } from '../pass-on-cookies.js';
import { PasskeySettings } from './passkey-settings.js';
import { REAUTHENTICATION_FAILED } from './reauthentication-failed-response.js';

const PASSKEY_ID_PARAM = 'passkeyId';

/** Adding and removing the user's Passkeys. */
@ApiTags('security')
@Controller('security/passkeys')
export class PasskeysController {
  constructor(private readonly passkeys: PasskeySettings) {}

  @Post('options')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    operationId: 'getPasskeyRegistrationOptions',
    summary: 'Options for the browser to create a new Passkey',
  })
  @ApiZodBody(ReauthenticationSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'WebAuthn creation options',
    schema: WebAuthnDataSchema,
  })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  async getPasskeyRegistrationOptions(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ReauthenticationSchema) proof: Reauthentication,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<WebAuthnData> {
    const { options, cookies } = await this.passkeys.registrationOptions(user, proof, client);
    passOnCookies(cookies, response);
    return options;
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ operationId: 'addPasskey', summary: 'Keep the Passkey the browser created' })
  @ApiZodBody(AddPasskeyRequestSchema)
  @ApiZodResponse({ status: HttpStatus.CREATED, description: 'Added', schema: PasskeySchema })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The passkey could not be verified for this site',
    schema: ApiErrorSchema,
  })
  async addPasskey(
    @CurrentUser() user: SignedInUser,
    @ZodBody(AddPasskeyRequestSchema) body: AddPasskeyRequest,
    @CurrentClient() client: ClientContext,
  ): Promise<Passkey> {
    return this.passkeys.add(user, body, client);
  }

  @Delete(`:${PASSKEY_ID_PARAM}`)
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ operationId: 'removePasskey', summary: 'Remove one of the user’s Passkeys' })
  @ApiSchemaParam(PASSKEY_ID_PARAM, PasskeyIdSchema)
  @ApiZodBody(ReauthenticationSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Removed' })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'The user has no such passkey',
    schema: ApiErrorSchema,
  })
  async removePasskey(
    @CurrentUser() user: SignedInUser,
    @Param(PASSKEY_ID_PARAM) passkeyId: string,
    @ZodBody(ReauthenticationSchema) proof: Reauthentication,
    @CurrentClient() client: ClientContext,
  ): Promise<void> {
    await this.passkeys.remove(user, passkeyId, proof, client);
  }
}
