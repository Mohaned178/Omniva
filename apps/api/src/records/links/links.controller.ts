import { Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiNoContentResponse, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  ConnectionSuggestionListSchema,
  ConnectionSuggestionsQuerySchema,
  CreateLinkRequestSchema,
  LinkIdSchema,
  LinkSchema,
  RecordIdSchema,
  RecordLinksSchema,
  TypeKeySchema,
  type ConnectionSuggestionList,
  type ConnectionSuggestionsQuery,
  type CreateLinkRequest,
  type LinkView,
  type RecordLinks as RecordLinksView,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { zodComponentRef } from '../../platform/http/zod-openapi-components.js';
import { ZodQuery } from '../../platform/http/zod-query.js';
import { ConnectionSuggestions } from './connection-suggestions.js';
import { RecordLinks } from './record-links.js';

const RECORD_ID_PARAM = 'recordId';
const LINK_ID_PARAM = 'linkId';

const NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such record or link in the workspace',
  schema: ApiErrorSchema,
} as const;

const INVALID_INPUT_RESPONSE = {
  status: HttpStatus.BAD_REQUEST,
  description: 'Invalid input, such as linking a record to itself',
  schema: ApiErrorSchema,
} as const;

/** Links between a workspace's records, and the connections Omniva suggests as one is made. */
@ApiTags('links')
@Controller('workspaces/:workspaceId')
export class LinksController {
  constructor(
    private readonly links: RecordLinks,
    private readonly suggestions: ConnectionSuggestions,
  ) {}

  @Get(`records/:${RECORD_ID_PARAM}/links`)
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'listRecordLinks',
    summary: 'Every link of a record, seen from its side',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The record’s links',
    schema: RecordLinksSchema,
  })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  async listRecordLinks(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordLinksView> {
    return this.links.list(access, recordId);
  }

  @Post(`records/:${RECORD_ID_PARAM}/links`)
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'createRecordLink',
    summary: 'Link a record to another of the workspace; an existing link is returned as it is',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodBody(CreateLinkRequestSchema)
  @ApiZodResponse({ status: HttpStatus.CREATED, description: 'The link', schema: LinkSchema })
  @ApiZodResponse(INVALID_INPUT_RESPONSE)
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  async createRecordLink(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @ZodBody(CreateLinkRequestSchema) body: CreateLinkRequest,
  ): Promise<LinkView> {
    return this.links.create(access, recordId, body);
  }

  @Delete(`records/:${RECORD_ID_PARAM}/links/:${LINK_ID_PARAM}`)
  @HttpCode(HttpStatus.NO_CONTENT)
  @RequiresRole('editor')
  @ApiOperation({ operationId: 'removeRecordLink', summary: 'Remove a link of a record' })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiSchemaParam(LINK_ID_PARAM, LinkIdSchema)
  @ApiNoContentResponse({ description: 'The link is gone from both records' })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  async removeRecordLink(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
    @Param(LINK_ID_PARAM) linkId: string,
  ): Promise<void> {
    await this.links.remove(access, recordId, linkId);
  }

  @Get('connection-suggestions')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'listConnectionSuggestions',
    summary: 'The records a new record of a Type might link to, by rule, for the user to confirm',
  })
  @ApiQuery({
    name: 'typeKey',
    required: true,
    schema: { allOf: [{ $ref: zodComponentRef(TypeKeySchema) }] },
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The suggestions, none when no record fits',
    schema: ConnectionSuggestionListSchema,
  })
  @ApiZodResponse(INVALID_INPUT_RESPONSE)
  async listConnectionSuggestions(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(ConnectionSuggestionsQuerySchema) query: ConnectionSuggestionsQuery,
  ): Promise<ConnectionSuggestionList> {
    return { suggestions: [...(await this.suggestions.forNewRecordOf(access, query.typeKey))] };
  }
}
