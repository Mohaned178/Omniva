import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  CalendarQuerySchema,
  CalendarSchema,
  LifeModuleSchema,
  type Calendar,
  type CalendarQuery,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { zodComponentRef } from '../platform/http/zod-openapi-components.js';
import { ZodQuery } from '../platform/http/zod-query.js';
import { WorkspaceCalendar } from './calendar.js';

/** The calendar of a workspace's Events and Key dates. */
@ApiTags('calendar')
@Controller('workspaces/:workspaceId/calendar')
export class CalendarController {
  constructor(private readonly calendar: WorkspaceCalendar) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getCalendar',
    summary: 'The Events and Key dates between two days, narrowed by module or Type',
  })
  @ApiQuery({ name: 'from', required: true, schema: { type: 'string', format: 'date' } })
  @ApiQuery({ name: 'to', required: true, schema: { type: 'string', format: 'date' } })
  @ApiQuery({
    name: 'module',
    required: false,
    schema: { allOf: [{ $ref: zodComponentRef(LifeModuleSchema) }] },
  })
  @ApiQuery({ name: 'typeKey', required: false, schema: { type: 'string' } })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The entries', schema: CalendarSchema })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a range that ends before it starts',
    schema: ApiErrorSchema,
  })
  async getCalendar(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(CalendarQuerySchema) query: CalendarQuery,
  ): Promise<Calendar> {
    return this.calendar.between(access, query);
  }
}
