import { Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  SaveSmartViewRequestSchema,
  SmartViewIdSchema,
  SmartViewSchema,
  SmartViewsSchema,
  type SaveSmartViewRequest,
  type SmartView,
  type SmartViews as SmartViewList,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { SmartViews } from './smart-views.js';

const VIEW_ID_PARAM = 'viewId';

/** The searches a member saved to run again by name. */
@ApiTags('search')
@Controller('workspaces/:workspaceId/smart-views')
export class SmartViewsController {
  constructor(private readonly views: SmartViews) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({ operationId: 'listSmartViews', summary: 'The member’s own saved searches' })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The smart views',
    schema: SmartViewsSchema,
  })
  async listSmartViews(@CurrentWorkspace() access: WorkspaceAccess): Promise<SmartViewList> {
    return this.views.list(access);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('viewer')
  @ApiOperation({ operationId: 'saveSmartView', summary: 'Save a search under a name' })
  @ApiZodBody(SaveSmartViewRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The smart view',
    schema: SmartViewSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as an empty name',
    schema: ApiErrorSchema,
  })
  async saveSmartView(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(SaveSmartViewRequestSchema) body: SaveSmartViewRequest,
  ): Promise<SmartView> {
    return this.views.save(access, body);
  }

  @Delete(`:${VIEW_ID_PARAM}`)
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'deleteSmartView',
    summary: 'Delete one of the member’s smart views',
  })
  @ApiSchemaParam(VIEW_ID_PARAM, SmartViewIdSchema)
  @ApiNoContentResponse({ description: 'The smart view is gone' })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such smart view of the member in the workspace',
    schema: ApiErrorSchema,
  })
  async deleteSmartView(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(VIEW_ID_PARAM) viewId: string,
  ): Promise<void> {
    await this.views.remove(access, viewId);
  }
}
