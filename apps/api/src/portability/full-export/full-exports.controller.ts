import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { ApiOperation, ApiProduces, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  FileLinkSchema,
  FullExportContentQuerySchema,
  FullExportIdSchema,
  FullExportListSchema,
  FullExportSchema,
  RequestFullExportSchema,
  type FileLink,
  type FullExport,
  type FullExportContentQuery,
  type FullExportList,
  type RequestFullExport,
} from '@omniva/schemas';
import type { Response } from 'express';
import type { SignedInUser } from '../../identity/authentication.js';
import type { ClientContext } from '../../identity/client-context.js';
import { CurrentClient } from '../../identity/current-client.decorator.js';
import { CurrentUser } from '../../identity/current-user.decorator.js';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { ZodQuery } from '../../platform/http/zod-query.js';
import { FullExports } from './full-exports.js';

const EXPORT_ID_PARAM = 'exportId';
const ZIP_MEDIA_TYPE = 'application/zip';
/** What the ZIP is saved as: nothing of the user's is in a header. */
const EXPORT_FILE_NAME = 'omniva-export.zip';

const EXPORT_NOT_FOUND = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such export in the workspace',
  schema: ApiErrorSchema,
} as const;

/** Taking everything out of a workspace as one ZIP (spec L137). */
@ApiTags('exports')
@Controller('workspaces/:workspaceId/exports')
export class FullExportsController {
  constructor(private readonly exports: FullExports) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'requestFullExport',
    summary:
      'Ask for everything as one ZIP, after Re-authentication; it is prepared in the background',
  })
  @ApiZodBody(RequestFullExportSchema)
  @ApiZodResponse({
    status: HttpStatus.ACCEPTED,
    description: 'The export, being prepared',
    schema: FullExportSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'The password, or the Second factor, is not right',
    schema: ApiErrorSchema,
  })
  async requestFullExport(
    @CurrentWorkspace() access: WorkspaceAccess,
    @CurrentUser() user: SignedInUser,
    @ZodBody(RequestFullExportSchema) body: RequestFullExport,
    @CurrentClient() client: ClientContext,
  ): Promise<FullExport> {
    return this.exports.request(access, user, body, client);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('owner')
  @ApiOperation({ operationId: 'listFullExports', summary: 'The latest exports, newest first' })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The exports',
    schema: FullExportListSchema,
  })
  async listFullExports(@CurrentWorkspace() access: WorkspaceAccess): Promise<FullExportList> {
    return this.exports.list(access);
  }

  @Get(`:${EXPORT_ID_PARAM}`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'getFullExport',
    summary: 'One export, and whether it is ready to download',
  })
  @ApiSchemaParam(EXPORT_ID_PARAM, FullExportIdSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The export', schema: FullExportSchema })
  @ApiZodResponse(EXPORT_NOT_FOUND)
  async getFullExport(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(EXPORT_ID_PARAM) exportId: string,
  ): Promise<FullExport> {
    return this.exports.get(access, exportId);
  }

  @Get(`:${EXPORT_ID_PARAM}/download-link`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'getFullExportDownloadLink',
    summary: 'A short-lived link that saves a ready export',
  })
  @ApiSchemaParam(EXPORT_ID_PARAM, FullExportIdSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The link', schema: FileLinkSchema })
  @ApiZodResponse(EXPORT_NOT_FOUND)
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The export is still being prepared, or did not finish',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.GONE,
    description: 'The export’s time to be downloaded has passed',
    schema: ApiErrorSchema,
  })
  async getFullExportDownloadLink(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(EXPORT_ID_PARAM) exportId: string,
  ): Promise<FileLink> {
    return this.exports.downloadLink(access, exportId);
  }

  @Get(`:${EXPORT_ID_PARAM}/content`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('owner')
  @ApiOperation({
    operationId: 'getFullExportContent',
    summary: 'The ZIP, through a link the download-link endpoint gave',
  })
  @ApiSchemaParam(EXPORT_ID_PARAM, FullExportIdSchema)
  @ApiQuery({ name: 'expires', required: true, schema: { type: 'integer' } })
  @ApiQuery({ name: 'signature', required: true, schema: { type: 'string' } })
  @ApiProduces(ZIP_MEDIA_TYPE)
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The ZIP',
    content: { [ZIP_MEDIA_TYPE]: { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiZodResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'The link has expired, or was altered or made for another export',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse(EXPORT_NOT_FOUND)
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The export is not ready',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.GONE,
    description: 'The export’s time to be downloaded has passed',
    schema: ApiErrorSchema,
  })
  async getFullExportContent(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(EXPORT_ID_PARAM) exportId: string,
    @ZodQuery(FullExportContentQuerySchema) query: FullExportContentQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const content = await this.exports.content(access, exportId, query);
    response.set({
      'Content-Disposition': `attachment; filename="${EXPORT_FILE_NAME}"`,
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "sandbox; default-src 'none'",
    });
    return new StreamableFile(content.bytes, { type: ZIP_MEDIA_TYPE, length: content.sizeBytes });
  }
}
