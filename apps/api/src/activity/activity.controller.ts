import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ACTIVITY_TIMELINE_DEFAULT_ENTRIES,
  ACTIVITY_TIMELINE_MAX_ENTRIES,
  ActivityTimelineQuerySchema,
  ApiErrorSchema,
  WorkspaceActivitySchema,
  type ActivityTimelineQuery,
  type WorkspaceActivity,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ZodQuery } from '../platform/http/zod-query.js';
import { WorkspaceActivityView } from './workspace-activity.js';

/** The Activity Timeline of changes in a workspace (GLOSSARY.md, Activity Timeline). */
@ApiTags('activity')
@Controller('workspaces/:workspaceId/activity')
export class ActivityController {
  constructor(private readonly activity: WorkspaceActivityView) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getActivityTimeline',
    summary: 'The latest changes in the workspace, including Omniva’s own, newest first',
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: {
      type: 'integer',
      minimum: 1,
      maximum: ACTIVITY_TIMELINE_MAX_ENTRIES,
      default: ACTIVITY_TIMELINE_DEFAULT_ENTRIES,
    },
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The changes',
    schema: WorkspaceActivitySchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a limit that is not a whole number',
    schema: ApiErrorSchema,
  })
  async getActivityTimeline(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(ActivityTimelineQuerySchema) { limit }: ActivityTimelineQuery,
  ): Promise<WorkspaceActivity> {
    return this.activity.latest(access, limit);
  }
}
