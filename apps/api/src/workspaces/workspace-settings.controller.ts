import { Controller, Get, Header, HttpStatus, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  UpdateWorkspaceSettingsRequestSchema,
  WorkspaceSettingsSchema,
  type UpdateWorkspaceSettingsRequest,
  type WorkspaceSettings,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { WorkspaceSettingsStore } from './workspace-settings-store.js';

/** When the workspace's members are notified: its time zone and quiet hours. */
@ApiTags('workspaces')
@Controller('workspaces/:workspaceId/settings')
export class WorkspaceSettingsController {
  constructor(private readonly settings: WorkspaceSettingsStore) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getWorkspaceSettings',
    summary: 'The workspace’s time zone and quiet hours',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The settings',
    schema: WorkspaceSettingsSchema,
  })
  async getWorkspaceSettings(
    @CurrentWorkspace() access: WorkspaceAccess,
  ): Promise<WorkspaceSettings> {
    return this.settings.read(access);
  }

  @Put()
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'updateWorkspaceSettings',
    summary: 'Choose the workspace’s time zone and quiet hours',
  })
  @ApiZodBody(UpdateWorkspaceSettingsRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The settings now',
    schema: WorkspaceSettingsSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'An unknown time zone, or quiet hours that end when they start',
    schema: ApiErrorSchema,
  })
  async updateWorkspaceSettings(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(UpdateWorkspaceSettingsRequestSchema) body: UpdateWorkspaceSettingsRequest,
  ): Promise<WorkspaceSettings> {
    return this.settings.update(access, body);
  }
}
