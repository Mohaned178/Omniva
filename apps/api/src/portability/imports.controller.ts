import { Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { ApiBody, ApiConsumes, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  IMPORT_FORMATS,
  ImportBatchIdSchema,
  ImportBatchSchema,
  ImportPreviewSchema,
  PreviewImportQuerySchema,
  RunImportQuerySchema,
  type ImportBatch,
  type ImportPreview,
  type PreviewImportQuery,
  type RunImportQuery,
} from '@omniva/schemas';
import type { Request } from 'express';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ZodQuery } from '../platform/http/zod-query.js';
import { ImportPreviews } from './import-previews.js';
import { ImportUndo } from './import-undo.js';
import { SPREADSHEET_MEDIA_TYPE, spreadsheetBytesOf } from './spreadsheet/spreadsheet-body.js';
import { SpreadsheetImports } from './spreadsheet-imports.js';

const IMPORT_BATCH_ID_PARAM = 'importBatchId';

const SPREADSHEET_BODY = {
  required: true,
  description: 'The spreadsheet’s bytes',
  schema: { type: 'string', format: 'binary' },
} as const;

const MAPPING_QUERY = {
  description:
    'Which column fills the title and each field, as JSON: {"title":0,"fields":{"expiresOn":2}}',
  schema: { type: 'string' },
} as const;

const INVALID_INPUT_RESPONSE = {
  status: HttpStatus.BAD_REQUEST,
  description: 'Invalid input, or a file that is not a readable spreadsheet of the kind named',
  schema: ApiErrorSchema,
} as const;

const TOO_LARGE_RESPONSE = {
  status: HttpStatus.PAYLOAD_TOO_LARGE,
  description: 'The spreadsheet holds more than an import reads',
  schema: ApiErrorSchema,
} as const;

const NOT_RAW_BYTES_RESPONSE = {
  status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
  description: `The body was not sent as ${SPREADSHEET_MEDIA_TYPE}`,
  schema: ApiErrorSchema,
} as const;

/** Importing a spreadsheet into a Type, and undoing the import (spec L136). */
@ApiTags('imports')
@Controller('workspaces/:workspaceId/imports')
export class ImportsController {
  constructor(
    private readonly previews: ImportPreviews,
    private readonly imports: SpreadsheetImports,
    private readonly undoing: ImportUndo,
  ) {}

  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'previewSpreadsheetImport',
    summary:
      'Check a spreadsheet, whose bytes are the body, against a Type: its columns, and each row as it would import. Saves nothing',
  })
  @ApiQuery({ name: 'typeKey', required: true, schema: { type: 'string' } })
  @ApiQuery({
    name: 'format',
    required: true,
    schema: { type: 'string', enum: [...IMPORT_FORMATS] },
  })
  @ApiQuery({ name: 'mapping', required: false, ...MAPPING_QUERY })
  @ApiConsumes(SPREADSHEET_MEDIA_TYPE)
  @ApiBody(SPREADSHEET_BODY)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'What the file would import',
    schema: ImportPreviewSchema,
  })
  @ApiZodResponse(INVALID_INPUT_RESPONSE)
  @ApiZodResponse(TOO_LARGE_RESPONSE)
  @ApiZodResponse(NOT_RAW_BYTES_RESPONSE)
  async previewSpreadsheetImport(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(PreviewImportQuerySchema) query: PreviewImportQuery,
    @Req() request: Request,
  ): Promise<ImportPreview> {
    return this.previews.preview(access, query, await spreadsheetBytesOf(request));
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'importSpreadsheet',
    summary:
      'Import a spreadsheet, whose bytes are the body, into a Type as one batch, skipping rows with a problem. Sent again with the same key, it changes nothing',
  })
  @ApiQuery({ name: 'typeKey', required: true, schema: { type: 'string' } })
  @ApiQuery({
    name: 'format',
    required: true,
    schema: { type: 'string', enum: [...IMPORT_FORMATS] },
  })
  @ApiQuery({ name: 'mapping', required: true, ...MAPPING_QUERY })
  @ApiQuery({ name: 'idempotencyKey', required: true, schema: { type: 'string', format: 'uuid' } })
  @ApiConsumes(SPREADSHEET_MEDIA_TYPE)
  @ApiBody(SPREADSHEET_BODY)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The import batch',
    schema: ImportBatchSchema,
  })
  @ApiZodResponse({
    ...INVALID_INPUT_RESPONSE,
    description: `${INVALID_INPUT_RESPONSE.description}, or no row that can be imported`,
  })
  @ApiZodResponse(TOO_LARGE_RESPONSE)
  @ApiZodResponse(NOT_RAW_BYTES_RESPONSE)
  async importSpreadsheet(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(RunImportQuerySchema) query: RunImportQuery,
    @Req() request: Request,
  ): Promise<ImportBatch> {
    return this.imports.run(access, query, await spreadsheetBytesOf(request));
  }

  @Post(`:${IMPORT_BATCH_ID_PARAM}/undo`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'undoSpreadsheetImport',
    summary: 'Undo an import as a whole, taking away the records it made',
  })
  @ApiSchemaParam(IMPORT_BATCH_ID_PARAM, ImportBatchIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The import batch, now undone',
    schema: ImportBatchSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such import in the workspace',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The import was undone already, or a record it made has been changed since',
    schema: ApiErrorSchema,
  })
  async undoSpreadsheetImport(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(IMPORT_BATCH_ID_PARAM) importBatchId: string,
  ): Promise<ImportBatch> {
    return this.undoing.undo(access, importBatchId);
  }
}
