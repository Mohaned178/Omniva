import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  LogMaintenanceRequestSchema,
  MaintenanceLoggedSchema,
  RecordIdSchema,
  RecordSchema,
  TrackClaimRequestSchema,
  type LogMaintenanceRequest,
  type MaintenanceLogged,
  type RecordView,
  type TrackClaimRequest,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { ClaimLibrary } from './claim-library.js';
import { MaintenanceLibrary } from './maintenance-library.js';

const RECORD_ID_PARAM = 'recordId';

const NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such record in the workspace',
  schema: ApiErrorSchema,
} as const;

const NOT_AN_ITEM_RESPONSE = {
  status: HttpStatus.CONFLICT,
  description: 'The record is not an Item, or the one named as doing the work is not a Person',
  schema: ApiErrorSchema,
} as const;

/** Keeping an Item going: the work done to it, and the claims made for it. */
@ApiTags('assets')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}`)
export class UpkeepController {
  constructor(
    private readonly maintenance: MaintenanceLibrary,
    private readonly claims: ClaimLibrary,
  ) {}

  @Post('maintenance')
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'logMaintenance',
    summary: 'Log work done to an Item as an Event that maintains it, with what it cost',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodBody(LogMaintenanceRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The work logged, and the Money record that costs the Item when it had a cost',
    schema: MaintenanceLoggedSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_AN_ITEM_RESPONSE)
  async logMaintenance(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @ZodBody(LogMaintenanceRequestSchema) body: LogMaintenanceRequest,
  ): Promise<MaintenanceLogged> {
    return this.maintenance.log(access, recordId, body);
  }

  @Post('claims')
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'trackClaim',
    summary:
      'Track a warranty or insurance claim for an Item as a Task with notes and a follow-up date',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodBody(TrackClaimRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The Task that tracks the claim, linked to the Item',
    schema: RecordSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_AN_ITEM_RESPONSE)
  async trackClaim(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @ZodBody(TrackClaimRequestSchema) body: TrackClaimRequest,
  ): Promise<RecordView> {
    return this.claims.track(access, recordId, body);
  }
}
