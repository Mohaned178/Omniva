import { Controller, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  CaptureIdSchema,
  CaptureSchema,
  CaptureSuggestionIdSchema,
  CreateCaptureRequestSchema,
  CreateRecordRequestSchema,
  InboxSchema,
  RecordSchema,
  type Capture,
  type CreateCaptureRequest,
  type CreateRecordRequest,
  type Inbox,
  type RecordView,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { CaptureSorting } from './capture-sorting.js';
import { Captures } from './captures.js';
import { SuggestionDecisions } from './suggestions/suggestion-decisions.js';

const CAPTURE_ID_PARAM = 'captureId';
const SUGGESTION_ID_PARAM = 'suggestionId';

const CAPTURE_NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such capture in the workspace',
  schema: ApiErrorSchema,
} as const;

/** Capture and the Inbox: putting things in, seeing what waits, sorting it into records. */
@ApiTags('capture')
@Controller('workspaces/:workspaceId/captures')
export class CapturesController {
  constructor(
    private readonly captures: Captures,
    private readonly sorting: CaptureSorting,
    private readonly decisions: SuggestionDecisions,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'createCapture',
    summary: 'Capture text or uploaded files into the Inbox, with optional hints',
  })
  @ApiZodBody(CreateCaptureRequestSchema)
  @ApiZodResponse({ status: HttpStatus.CREATED, description: 'The capture', schema: CaptureSchema })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a capture with neither text nor a file',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such file or likely record in the workspace',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'A file is already attached to a record or waiting in a capture',
    schema: ApiErrorSchema,
  })
  async createCapture(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(CreateCaptureRequestSchema) body: CreateCaptureRequest,
  ): Promise<Capture> {
    return this.captures.capture(access, body);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getInbox',
    summary: 'The captures waiting to be sorted, newest first',
  })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The Inbox', schema: InboxSchema })
  async getInbox(@CurrentWorkspace() access: WorkspaceAccess): Promise<Inbox> {
    return this.captures.inbox(access);
  }

  @Get(`:${CAPTURE_ID_PARAM}`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({ operationId: 'getCapture', summary: 'One capture still waiting in the Inbox' })
  @ApiSchemaParam(CAPTURE_ID_PARAM, CaptureIdSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The capture', schema: CaptureSchema })
  @ApiZodResponse(CAPTURE_NOT_FOUND_RESPONSE)
  async getCapture(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(CAPTURE_ID_PARAM) captureId: string,
  ): Promise<Capture> {
    return this.captures.get(access, captureId);
  }

  @Post(`:${CAPTURE_ID_PARAM}/sort`)
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'sortCapture',
    summary:
      'Sort a capture into a new record of a Type: its files move onto the record, and the likely record is linked',
  })
  @ApiSchemaParam(CAPTURE_ID_PARAM, CaptureIdSchema)
  @ApiZodBody(CreateRecordRequestSchema)
  @ApiZodResponse({ status: HttpStatus.CREATED, description: 'The record', schema: RecordSchema })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a field the Type does not have',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse(CAPTURE_NOT_FOUND_RESPONSE)
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The capture has already been sorted',
    schema: ApiErrorSchema,
  })
  async sortCapture(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(CAPTURE_ID_PARAM) captureId: string,
    @ZodBody(CreateRecordRequestSchema) body: CreateRecordRequest,
  ): Promise<RecordView> {
    return this.sorting.sort(access, captureId, body);
  }

  @Post(`:${CAPTURE_ID_PARAM}/suggestions/:${SUGGESTION_ID_PARAM}/confirm`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'confirmCaptureSuggestion',
    summary:
      'Confirm a suggestion: the capture is given the record it likely belongs with, or merged into the capture it duplicates',
  })
  @ApiSchemaParam(CAPTURE_ID_PARAM, CaptureIdSchema)
  @ApiSchemaParam(SUGGESTION_ID_PARAM, CaptureSuggestionIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The capture the user is left with',
    schema: CaptureSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such capture, suggestion or record in the workspace',
    schema: ApiErrorSchema,
  })
  async confirmCaptureSuggestion(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(CAPTURE_ID_PARAM) captureId: string,
    @Param(SUGGESTION_ID_PARAM) suggestionId: string,
  ): Promise<Capture> {
    return this.decisions.confirm(access, captureId, suggestionId);
  }

  @Post(`:${CAPTURE_ID_PARAM}/suggestions/:${SUGGESTION_ID_PARAM}/dismiss`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'dismissCaptureSuggestion',
    summary: 'Set a suggestion aside; nothing else changes',
  })
  @ApiSchemaParam(CAPTURE_ID_PARAM, CaptureIdSchema)
  @ApiSchemaParam(SUGGESTION_ID_PARAM, CaptureSuggestionIdSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The capture', schema: CaptureSchema })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such capture or suggestion in the workspace',
    schema: ApiErrorSchema,
  })
  async dismissCaptureSuggestion(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(CAPTURE_ID_PARAM) captureId: string,
    @Param(SUGGESTION_ID_PARAM) suggestionId: string,
  ): Promise<Capture> {
    return this.decisions.dismiss(access, captureId, suggestionId);
  }
}
