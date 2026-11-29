import { Controller, Get, Header, HttpStatus, Put } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  OverviewSchema,
  SetAreaCardsRequestSchema,
  type Overview,
  type SetAreaCardsRequest,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { AreaCards } from './area-cards.js';
import { OverviewOfWorkspace } from './overview.js';

/** The Overview a member lands on, and how they arrange its area cards. */
@ApiTags('overview')
@Controller('workspaces/:workspaceId/overview')
export class OverviewController {
  constructor(
    private readonly overview: OverviewOfWorkspace,
    private readonly areaCards: AreaCards,
  ) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getOverview',
    summary: 'What needs attention, a card per area in use, and the latest changes',
  })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The Overview', schema: OverviewSchema })
  async getOverview(@CurrentWorkspace() access: WorkspaceAccess): Promise<Overview> {
    return this.overview.of(access);
  }

  @Put('area-cards')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'setAreaCards',
    summary: 'Hide or reorder the member’s own area cards',
  })
  @ApiZodBody(SetAreaCardsRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The arrangement now kept',
    schema: SetAreaCardsRequestSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as an area named twice',
    schema: ApiErrorSchema,
  })
  async setAreaCards(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(SetAreaCardsRequestSchema) body: SetAreaCardsRequest,
  ): Promise<SetAreaCardsRequest> {
    return { areas: [...(await this.areaCards.arrange(access, body.areas))] };
  }
}
