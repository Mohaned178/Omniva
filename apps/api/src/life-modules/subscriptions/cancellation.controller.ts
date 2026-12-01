import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  CancellationStartedSchema,
  RecordIdSchema,
  RecordSchema,
  type CancellationStarted,
  type RecordView,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { CancellationLibrary } from './cancellation-library.js';

const RECORD_ID_PARAM = 'recordId';

const NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such record in the workspace',
  schema: ApiErrorSchema,
} as const;

const WRONG_STATE_RESPONSE = {
  status: HttpStatus.CONFLICT,
  description: 'The record is not in a state this applies to',
  schema: ApiErrorSchema,
} as const;

/** Cancelling an Obligation safely: Omniva asks, and never assumes it has ended. */
@ApiTags('subscriptions')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}/cancellation`)
export class CancellationController {
  constructor(private readonly cancellation: CancellationLibrary) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'startCancellation',
    summary:
      'Mark an Obligation ending, make a Task to cancel it and show how to cancel from the notes on it',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'How to cancel, the Task made and the Obligation, now ending',
    schema: CancellationStartedSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(WRONG_STATE_RESPONSE)
  async startCancellation(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<CancellationStarted> {
    return this.cancellation.start(access, recordId);
  }

  @Post('confirm')
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'confirmCancellation',
    summary: 'End an ending Obligation, because the user confirmed it has really ended',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The Obligation, now ended',
    schema: RecordSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(WRONG_STATE_RESPONSE)
  async confirmCancellation(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordView> {
    return this.cancellation.confirm(access, recordId);
  }

  @Post('withdraw')
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'withdrawCancellation',
    summary: 'Put an ending Obligation back in use, because the user decided to keep it',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The Obligation, active again',
    schema: RecordSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(WRONG_STATE_RESPONSE)
  async withdrawCancellation(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordView> {
    return this.cancellation.withdraw(access, recordId);
  }
}
