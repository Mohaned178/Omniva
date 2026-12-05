import { Controller, Get, Header, HttpCode, HttpStatus, Post, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  CalendarFeedSettingsSchema,
  UpdateCalendarFeedRequestSchema,
  type CalendarFeedSettings,
  type UpdateCalendarFeedRequest,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { CalendarFeedSettingsStore } from './calendar-feed-settings.js';

/** How the workspace's Calendar feed is set up: the owner alone sees its secret link. */
@ApiTags('calendar-feed')
@Controller('workspaces/:workspaceId/calendar-feed')
export class CalendarFeedSettingsController {
  constructor(private readonly settings: CalendarFeedSettingsStore) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'getCalendarFeed',
    summary: 'Whether the calendar feed is on, its secret link and what leaves Omniva',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The calendar feed',
    schema: CalendarFeedSettingsSchema,
  })
  async getCalendarFeed(
    @CurrentWorkspace() access: WorkspaceAccess,
  ): Promise<CalendarFeedSettings> {
    return this.settings.read(access);
  }

  @Put()
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'updateCalendarFeed',
    summary: 'Turn the calendar feed on or off and choose its titles',
  })
  @ApiZodBody(UpdateCalendarFeedRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The calendar feed now; its link is secret and stops working once it is off',
    schema: CalendarFeedSettingsSchema,
  })
  async updateCalendarFeed(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(UpdateCalendarFeedRequestSchema) body: UpdateCalendarFeedRequest,
  ): Promise<CalendarFeedSettings> {
    return this.settings.update(access, body);
  }

  @Post('link')
  @HttpCode(HttpStatus.OK)
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'replaceCalendarFeedLink',
    summary: 'Make a new secret link; the old one stops working at once',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The calendar feed with its new link',
    schema: CalendarFeedSettingsSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The feed is off, so there is no link to replace',
    schema: ApiErrorSchema,
  })
  async replaceCalendarFeedLink(
    @CurrentWorkspace() access: WorkspaceAccess,
  ): Promise<CalendarFeedSettings> {
    return this.settings.replaceLink(access);
  }
}
