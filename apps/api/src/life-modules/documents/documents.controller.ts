import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  DOCUMENT_VIEWS,
  DocumentListQuerySchema,
  RecordListSchema,
  type DocumentListQuery,
  type RecordList,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ZodQuery } from '../../platform/http/zod-query.js';
import { DocumentLibrary } from './document-library.js';

/** Documents in a workspace: finding them through smart views, Types and tags. */
@ApiTags('documents')
@Controller('workspaces/:workspaceId/documents')
export class DocumentsController {
  constructor(private readonly library: DocumentLibrary) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'listDocuments',
    summary: 'The documents in use, by smart view, Type or tag; there is no folder tree',
  })
  @ApiQuery({
    name: 'view',
    required: false,
    schema: { type: 'string', enum: [...DOCUMENT_VIEWS] },
  })
  @ApiQuery({ name: 'typeKey', required: false, schema: { type: 'string' } })
  @ApiQuery({ name: 'tag', required: false, schema: { type: 'string' } })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The documents', schema: RecordListSchema })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a view that does not exist',
    schema: ApiErrorSchema,
  })
  async listDocuments(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(DocumentListQuerySchema) query: DocumentListQuery,
  ): Promise<RecordList> {
    return this.library.list(access, query);
  }
}
