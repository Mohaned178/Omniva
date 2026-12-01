import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  RecordIdSchema,
  WarrantyStatusSchema,
  type WarrantyStatus,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { WarrantyLibrary } from './warranty-library.js';

const RECORD_ID_PARAM = 'recordId';

const NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such record in the workspace',
  schema: ApiErrorSchema,
} as const;

/** An Item's warranty. */
@ApiTags('assets')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}`)
export class WarrantyController {
  constructor(private readonly warranty: WarrantyLibrary) {}

  @Get('warranty')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getWarrantyStatus',
    summary: 'Whether an Item is under warranty today, from the day its warranty ends',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'Under warranty until a day, past it, not recorded, or ended with the Item',
    schema: WarrantyStatusSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  async getWarrantyStatus(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<WarrantyStatus> {
    return this.warranty.statusOf(access, recordId);
  }
}
