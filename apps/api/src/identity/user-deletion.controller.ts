import { Controller, HttpCode, HttpStatus, Post, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { ReauthenticationSchema, type Reauthentication } from '@omniva/schemas';
import type { Response } from 'express';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import type { SignedInUser } from './authentication.js';
import type { ClientContext } from './client-context.js';
import { CurrentClient } from './current-client.decorator.js';
import { CurrentUser } from './current-user.decorator.js';
import { passOnCookies } from './pass-on-cookies.js';
import { REAUTHENTICATION_FAILED } from './security-settings/reauthentication-failed-response.js';
import { UserDeletion } from './user-deletion.js';

/** The signed-in user leaving Omniva (GLOSSARY.md, User deletion). */
@ApiTags('user')
@Controller('user')
export class UserDeletionController {
  constructor(private readonly deletion: UserDeletion) {}

  @Post('deletion')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    operationId: 'deleteUser',
    summary:
      'Delete the signed-in user with everything of theirs, shredding their workspace’s key, ' +
      'and sign every Device out',
  })
  @ApiZodBody(ReauthenticationSchema)
  @ApiResponse({ status: HttpStatus.NO_CONTENT, description: 'Deleted and signed out' })
  @ApiZodResponse(REAUTHENTICATION_FAILED)
  async deleteUser(
    @CurrentUser() user: SignedInUser,
    @ZodBody(ReauthenticationSchema) body: Reauthentication,
    @CurrentClient() client: ClientContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    passOnCookies(await this.deletion.delete(user, body, client), response);
  }
}
