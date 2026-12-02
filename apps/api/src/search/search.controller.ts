import { Controller, Get, Header, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  SearchQuerySchema,
  SearchResultsSchema,
  type SearchQuery,
  type SearchResults,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ZodQuery } from '../platform/http/zod-query.js';
import { Searching } from './searching.js';

/** Finding anything in the workspace: records and Captures, with what is attached to them. */
@ApiTags('search')
@Controller('workspaces/:workspaceId/search')
export class SearchController {
  constructor(private readonly searching: Searching) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'search',
    summary:
      'Records and Captures by title, Type, tag, field and the titles of linked records, each with what is attached',
  })
  @ApiQuery({ name: 'q', required: true, schema: { type: 'string' } })
  @ApiQuery({ name: 'typeKey', required: false, schema: { type: 'string' } })
  @ApiQuery({ name: 'tag', required: false, schema: { type: 'string' } })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'What was found',
    schema: SearchResultsSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a search with no words',
    schema: ApiErrorSchema,
  })
  async search(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodQuery(SearchQuerySchema) query: SearchQuery,
  ): Promise<SearchResults> {
    return this.searching.find(access, query);
  }
}
