import { Controller, Get, Header, HttpStatus, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  DigestSettingsSchema,
  UpdateDigestSettingsRequestSchema,
  type DigestSettings,
  type UpdateDigestSettingsRequest,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { DigestSettingsStore } from './digest-settings-store.js';

/** How the workspace's digest comes: its cadence and what it may contain. */
@ApiTags('digest')
@Controller('workspaces/:workspaceId/digest/settings')
export class DigestSettingsController {
  constructor(private readonly settings: DigestSettingsStore) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getDigestSettings',
    summary: 'How the digest comes: its cadence, connection suggestions and quiet-week line',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The digest settings',
    schema: DigestSettingsSchema,
  })
  async getDigestSettings(@CurrentWorkspace() access: WorkspaceAccess): Promise<DigestSettings> {
    return this.settings.read(access);
  }

  @Put()
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'updateDigestSettings',
    summary: 'Choose how often the digest comes and what it may contain',
  })
  @ApiZodBody(UpdateDigestSettingsRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The digest settings now',
    schema: DigestSettingsSchema,
  })
  async updateDigestSettings(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(UpdateDigestSettingsRequestSchema) body: UpdateDigestSettingsRequest,
  ): Promise<DigestSettings> {
    return this.settings.update(access, body);
  }
}
