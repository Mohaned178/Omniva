import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { LatestDigestSchema, type LatestDigest } from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { LatestDigestOfWorkspace } from './latest-digest.js';

/** The digest in the app: the latest one sent, which the user acts on entry by entry. */
@ApiTags('digest')
@Controller('workspaces/:workspaceId/digest')
export class DigestController {
  constructor(private readonly latest: LatestDigestOfWorkspace) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getLatestDigest',
    summary: 'The latest digest, with each entry the user can act on',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The latest digest, or none yet',
    schema: LatestDigestSchema,
  })
  async getLatestDigest(@CurrentWorkspace() access: WorkspaceAccess): Promise<LatestDigest> {
    return this.latest.get(access);
  }
}
