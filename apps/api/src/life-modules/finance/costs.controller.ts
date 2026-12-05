import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  CostOfOwnershipSchema,
  ProjectedMoneySchema,
  RecordIdSchema,
  type CostOfOwnership,
  type ProjectedMoney,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { CostLibrary } from './cost-library.js';

const RECORD_ID_PARAM = 'recordId';

/** What things cost: the Money records Obligations project, and a record's cost of ownership. */
@ApiTags('costs')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}`)
export class CostsController {
  constructor(private readonly library: CostLibrary) {}

  @Get('projected-money')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getProjectedMoney',
    summary: 'The Money records an Obligation projects for each cycle in the thirteen months ahead',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description:
      'The projected Money records, soonest first; none for a record with no cycles to cost',
    schema: ProjectedMoneySchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async getProjectedMoney(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<ProjectedMoney> {
    return this.library.projectedMoneyOf(access, recordId);
  }

  @Get('cost-of-ownership')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getCostOfOwnership',
    summary: 'What a record costs, stating what it includes and which parts are projected',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The cost of ownership',
    schema: CostOfOwnershipSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async getCostOfOwnership(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<CostOfOwnership> {
    return this.library.costOfOwnershipOf(access, recordId);
  }
}
