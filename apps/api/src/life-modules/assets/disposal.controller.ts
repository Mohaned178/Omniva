import { Controller, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  DisposalStateSchema,
  DisposeRequestSchema,
  DisposedSchema,
  RecordIdSchema,
  RecordSchema,
  type Disposed,
  type DisposalState,
  type DisposeRequest,
  type RecordView,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { DisposalLibrary } from './disposal-library.js';

const RECORD_ID_PARAM = 'recordId';
const OBLIGATION_ID_PARAM = 'obligationId';

const NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such record in the workspace, or the Obligation is not linked to the Item',
  schema: ApiErrorSchema,
} as const;

const WRONG_STATE_RESPONSE = {
  status: HttpStatus.CONFLICT,
  description: 'The record is not an Item, or not in a state this applies to',
  schema: ApiErrorSchema,
} as const;

/** Disposing of an Item: Omniva asks about what is linked to it, and never assumes. */
@ApiTags('assets')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}/disposal`)
export class DisposalController {
  constructor(private readonly disposal: DisposalLibrary) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'disposeOfItem',
    summary:
      'Mark an Item sold, given away or discarded, and list the linked Obligations to ask about',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodBody(DisposeRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The Item, now disposed, what was said and the Obligations still to ask about',
    schema: DisposedSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(WRONG_STATE_RESPONSE)
  async disposeOfItem(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @ZodBody(DisposeRequestSchema) body: DisposeRequest,
  ): Promise<Disposed> {
    return this.disposal.dispose(access, recordId, body);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getDisposal',
    summary: 'What was said when an Item was disposed of, and the Obligations still to ask about',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The disposal, null while the Item is owned, and the Obligations not yet ended',
    schema: DisposalStateSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(WRONG_STATE_RESPONSE)
  async getDisposal(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<DisposalState> {
    return this.disposal.stateOf(access, recordId);
  }

  @Post(`obligations/:${OBLIGATION_ID_PARAM}/ended`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'confirmObligationEnded',
    summary: 'End an Obligation linked to a disposed Item, because the user confirmed it has ended',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiSchemaParam(OBLIGATION_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The Obligation, now ended',
    schema: RecordSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(WRONG_STATE_RESPONSE)
  async confirmObligationEnded(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @Param(OBLIGATION_ID_PARAM) obligationId: string,
  ): Promise<RecordView> {
    return this.disposal.confirmObligationEnded(access, recordId, obligationId);
  }
}
