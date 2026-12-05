import { Controller, Get, Header, HttpStatus, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  PriceHistorySchema,
  RecordIdSchema,
  type PriceHistory,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { PriceHistoryLibrary } from './price-history-library.js';

const RECORD_ID_PARAM = 'recordId';

/** The prices an Obligation has had, so a rise is noticed. */
@ApiTags('subscriptions')
@Controller(`workspaces/:workspaceId/records/:${RECORD_ID_PARAM}/price-history`)
export class PriceHistoryController {
  constructor(private readonly history: PriceHistoryLibrary) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getPriceHistory',
    summary: 'The prices an Obligation has had, oldest first, and the change since a year ago',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The price history; empty for a record with no price',
    schema: PriceHistorySchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async getPriceHistory(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<PriceHistory> {
    return this.history.of(access, recordId);
  }
}
