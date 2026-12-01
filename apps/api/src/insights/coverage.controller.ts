import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, CoverageSchema, RecordIdSchema, type Coverage } from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { CoverageLibrary } from './coverage-library.js';

const RECORD_ID_PARAM = 'recordId';

/** What covers a record: possible cover through where it is, and overlapping cover. */
@ApiTags('insights')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}`)
export class CoverageController {
  constructor(private readonly library: CoverageLibrary) {}

  @Get('coverage')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getCoverage',
    summary: 'What may cover an item through where it is located, and policies that overlap on it',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The Inferred connections of cover, empty when there is nothing to say',
    schema: CoverageSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async getCoverage(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<Coverage> {
    return this.library.of(access, recordId);
  }
}
