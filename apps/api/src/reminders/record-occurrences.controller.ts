import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  RecordIdSchema,
  RecordOccurrencesSchema,
  type RecordOccurrences,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { RecordOccurrenceWindow } from './record-occurrence-window.js';

const RECORD_ID_PARAM = 'recordId';

/** The days a record's Key dates fall on, its recurring ones repeated (GLOSSARY.md, Occurrence). */
@ApiTags('key-dates')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}/occurrences`)
export class RecordOccurrencesController {
  constructor(private readonly window: RecordOccurrenceWindow) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'listRecordOccurrences',
    summary: 'The days a record’s Key dates fall on in the thirteen months ahead',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The occurrences, soonest first',
    schema: RecordOccurrencesSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async listRecordOccurrences(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordOccurrences> {
    return this.window.of(access, recordId);
  }
}
