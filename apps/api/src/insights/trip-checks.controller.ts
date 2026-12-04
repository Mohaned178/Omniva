import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, RecordIdSchema, TripChecksSchema, type TripChecks } from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { TripChecksLibrary } from './trip-checks-library.js';

const RECORD_ID_PARAM = 'recordId';

/** The checks of a Trip: its status by date, Identity documents and insurance for each Traveller. */
@ApiTags('insights')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}`)
export class TripChecksController {
  constructor(private readonly library: TripChecksLibrary) {}

  @Get('trip-checks')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getTripChecks',
    summary:
      'Where a trip is by date, and for each traveller whether their identity document and a policy cover the trip',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The trip checks, with a traveller for each person the trip involves',
    schema: TripChecksSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The record is not a trip',
    schema: ApiErrorSchema,
  })
  async getTripChecks(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<TripChecks> {
    return this.library.of(access, recordId);
  }
}
