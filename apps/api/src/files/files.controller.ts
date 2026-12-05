import {
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
  Res,
  StreamableFile,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiProduces,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import {
  ApiErrorSchema,
  AttachFileRequestSchema,
  FILE_DISPOSITIONS,
  FileContentQuerySchema,
  FileIdSchema,
  FileLinkSchema,
  RecordFilesSchema,
  RecordIdSchema,
  StoredFileSchema,
  UploadFileQuerySchema,
  type AttachFileRequest,
  type FileContentQuery,
  type FileLink,
  type RecordFiles,
  type StoredFile,
  type UploadFileQuery,
} from '@omniva/schemas';
import type { Request, Response } from 'express';
import { AppConfig } from '../platform/config/app-config.js';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { ZodQuery } from '../platform/http/zod-query.js';
import { UploadNotRawBytes } from './errors/upload-not-raw-bytes.js';
import { contentDispositionOf } from './content-disposition.js';
import { DocumentPacks } from './document-packs.js';
import { FileAttachments } from './file-attachments.js';
import { FileLibrary, type FileContent } from './file-library.js';
import { FileUploads, type UploadBody } from './file-uploads.js';

const FILE_ID_PARAM = 'fileId';
/** The one body an upload is sent as: the file's bytes, whatever kind of file it is. */
const RAW_BYTES_MEDIA_TYPE = 'application/octet-stream';
const RECORD_ID_PARAM = 'recordId';
const ZIP_MEDIA_TYPE = 'application/zip';
/** What a pack is saved as: a record's title is the user's content, so it is not put in a header. */
const DOCUMENT_PACK_FILE_NAME = 'documents.zip';

const FILE_NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such file in the workspace',
  schema: ApiErrorSchema,
} as const;

const NOT_AVAILABLE_RESPONSE = {
  status: HttpStatus.CONFLICT,
  description: 'The file is still being scanned, or the scan found malware',
  schema: ApiErrorSchema,
} as const;

/**
 * Headers that keep a served file from acting as a page of the API's origin: the browser takes
 * the declared type as given, and a saved file runs nothing. A preview may be framed by the web
 * app only.
 */
function presentationHeadersOf(content: FileContent, webOrigin: string): Record<string, string> {
  const policy =
    content.disposition === 'attachment'
      ? "sandbox; default-src 'none'"
      : `frame-ancestors ${webOrigin}`;
  return {
    'Content-Disposition': contentDispositionOf(content.disposition, content.fileName),
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': policy,
  };
}

function ApiFileIdParam(): MethodDecorator {
  return ApiSchemaParam(FILE_ID_PARAM, FileIdSchema);
}

/**
 * The request's body as the file's raw bytes. Express reads a JSON or form body before any
 * handler runs, so a body sent as anything else may no longer be there to store.
 */
function uploadBodyOf(request: Request): UploadBody {
  const isRawBytes = typeof request.is(RAW_BYTES_MEDIA_TYPE) === 'string';
  if (!isRawBytes) {
    throw new UploadNotRawBytes(`An upload's body must be sent as ${RAW_BYTES_MEDIA_TYPE}.`);
  }
  return { stream: request, declaredBytes: declaredBytesOf(request) };
}

/** The declared `Content-Length`, or undefined when the request declared none. */
function declaredBytesOf(request: Request): number | undefined {
  const header = request.headers['content-length'];
  const bytes = header === undefined ? Number.NaN : Number(header);
  return Number.isSafeInteger(bytes) && bytes >= 0 ? bytes : undefined;
}

/** Files in a workspace: uploading, attaching, previewing and downloading them. */
@ApiTags('files')
@Controller('workspaces/:workspaceId')
export class FilesController {
  constructor(
    private readonly uploads: FileUploads,
    private readonly attachments: FileAttachments,
    private readonly library: FileLibrary,
    private readonly packs: DocumentPacks,
    private readonly config: AppConfig,
  ) {}

  @Post('files')
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'uploadFile',
    summary: 'Upload a file, whose bytes are the body; it is scanned before it can be opened',
  })
  @ApiQuery({ name: 'name', required: true, schema: { type: 'string', maxLength: 255 } })
  @ApiQuery({ name: 'mediaType', required: true, schema: { type: 'string' } })
  @ApiQuery({
    name: 'recordId',
    required: false,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiConsumes(RAW_BYTES_MEDIA_TYPE)
  @ApiBody({
    required: true,
    description: 'The file’s bytes',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The file, still being scanned',
    schema: StoredFileSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, or a body that is not the size it said',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.LENGTH_REQUIRED,
    description: 'The upload did not say how many bytes it holds',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.PAYLOAD_TOO_LARGE,
    description: 'The file is larger than the plan allows',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.UNSUPPORTED_MEDIA_TYPE,
    description: `The body was not sent as ${RAW_BYTES_MEDIA_TYPE}`,
    schema: ApiErrorSchema,
  })
  async uploadFile(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(UploadFileQuerySchema) query: UploadFileQuery,
    @Req() request: Request,
  ): Promise<StoredFile> {
    return this.uploads.upload(access, query, uploadBodyOf(request));
  }

  @Get(`files/:${FILE_ID_PARAM}`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({ operationId: 'getFile', summary: 'One file and where its scan stands' })
  @ApiFileIdParam()
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The file', schema: StoredFileSchema })
  @ApiZodResponse(FILE_NOT_FOUND_RESPONSE)
  async getFile(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(FILE_ID_PARAM) fileId: string,
  ): Promise<StoredFile> {
    return this.library.get(access, fileId);
  }

  @Get(`files/:${FILE_ID_PARAM}/download-link`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getFileDownloadLink',
    summary: 'A short-lived link that saves an available file, for the signed-in member',
  })
  @ApiFileIdParam()
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The link', schema: FileLinkSchema })
  @ApiZodResponse(FILE_NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_AVAILABLE_RESPONSE)
  async getFileDownloadLink(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(FILE_ID_PARAM) fileId: string,
  ): Promise<FileLink> {
    return this.library.downloadLink(access, fileId);
  }

  @Get(`files/:${FILE_ID_PARAM}/preview-link`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getFilePreviewLink',
    summary: 'A short-lived link that shows an available image or PDF in the page',
  })
  @ApiFileIdParam()
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The link', schema: FileLinkSchema })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The file is neither an image nor a PDF',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse(FILE_NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_AVAILABLE_RESPONSE)
  async getFilePreviewLink(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(FILE_ID_PARAM) fileId: string,
  ): Promise<FileLink> {
    return this.library.previewLink(access, fileId);
  }

  @Get(`files/:${FILE_ID_PARAM}/content`)
  @Header('Cache-Control', 'private, no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getFileContent',
    summary:
      'The bytes of an available file, decrypted, through a link from download-link or preview-link',
  })
  @ApiFileIdParam()
  @ApiQuery({
    name: 'disposition',
    required: true,
    schema: { type: 'string', enum: [...FILE_DISPOSITIONS] },
  })
  @ApiQuery({ name: 'expires', required: true, schema: { type: 'integer' } })
  @ApiQuery({ name: 'signature', required: true, schema: { type: 'string' } })
  @ApiProduces('application/octet-stream')
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The file’s bytes',
    content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'The file is neither an image nor a PDF, so cannot be shown in the page',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.FORBIDDEN,
    description: 'The link has expired, or was altered or made for another file',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse(FILE_NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_AVAILABLE_RESPONSE)
  @ApiZodResponse({
    status: HttpStatus.GONE,
    description: 'The workspace’s data has been deleted',
    schema: ApiErrorSchema,
  })
  async getFileContent(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(FILE_ID_PARAM) fileId: string,
    @ZodQuery(FileContentQuerySchema) query: FileContentQuery,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const content = await this.library.content(access, fileId, query);
    response.set(presentationHeadersOf(content, this.config.webOrigin));
    return new StreamableFile(content.bytes, {
      type: content.mediaType,
      length: content.sizeBytes,
    });
  }

  @Post(`files/:${FILE_ID_PARAM}/attach`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'attachFile',
    summary: 'Attach a file to a record, in place of any record it was attached to',
  })
  @ApiFileIdParam()
  @ApiZodBody(AttachFileRequestSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The file', schema: StoredFileSchema })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such file or record in the workspace',
    schema: ApiErrorSchema,
  })
  async attachFile(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(FILE_ID_PARAM) fileId: string,
    @ZodBody(AttachFileRequestSchema) body: AttachFileRequest,
  ): Promise<StoredFile> {
    return this.attachments.attach(access, fileId, body.recordId);
  }

  @Get(`records/:${RECORD_ID_PARAM}/files`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'listRecordFiles',
    summary: 'The files attached to a record, newest first',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The files',
    schema: RecordFilesSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async listRecordFiles(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordFiles> {
    return this.library.attachedTo(access, recordId);
  }

  @Get(`records/:${RECORD_ID_PARAM}/files.zip`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'downloadRecordDocumentPack',
    summary: 'The files of a record and of the Documents linked to it, as one ZIP',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiProduces(ZIP_MEDIA_TYPE)
  @ApiResponse({
    status: HttpStatus.OK,
    description: 'The ZIP of every available file',
    content: { [ZIP_MEDIA_TYPE]: { schema: { type: 'string', format: 'binary' } } },
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async downloadRecordDocumentPack(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<StreamableFile> {
    const zip = await this.packs.of(access, recordId);
    response.attachment(DOCUMENT_PACK_FILE_NAME);
    return new StreamableFile(zip, { type: ZIP_MEDIA_TYPE });
  }
}
