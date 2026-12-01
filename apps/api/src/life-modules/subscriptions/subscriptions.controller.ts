import { Controller, Get, Header, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AddedFromChecklistSchema,
  AddFromChecklistRequestSchema,
  ApiErrorSchema,
  ChecklistSchema,
  RecurringViewSchema,
  type AddedFromChecklist,
  type AddFromChecklistRequest,
  type Checklist,
  type RecurringView,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { ChecklistLibrary } from './checklist-library.js';
import { RecurringLibrary } from './recurring-library.js';

/** Subscriptions & Services in a workspace: the checklist and everything recurring. */
@ApiTags('subscriptions')
@Controller('workspaces/:workspaceId')
export class SubscriptionsController {
  constructor(
    private readonly recurring: RecurringLibrary,
    private readonly checklist: ChecklistLibrary,
  ) {}

  @Get('recurring')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getRecurring',
    summary:
      'Everything the user is committed to across modules, with monthly and yearly totals and renewals soonest first',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The commitments and what they add up to',
    schema: RecurringViewSchema,
  })
  async getRecurring(@CurrentWorkspace() access: WorkspaceAccess): Promise<RecurringView> {
    return this.recurring.view(access);
  }

  @Get('subscriptions/checklist')
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({
    operationId: 'getSubscriptionChecklist',
    summary: 'Common categories and named services to add many subscriptions at once; no prices',
  })
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The categories, each with the names of its services',
    schema: ChecklistSchema,
  })
  getSubscriptionChecklist(): Checklist {
    return this.checklist.checklist();
  }

  @Post('subscriptions/checklist')
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'addSubscriptionsFromChecklist',
    summary: 'Add a subscription, with a name and no price yet, for each service ticked',
  })
  @ApiZodBody(AddFromChecklistRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The subscriptions made, and the names of those the user already had',
    schema: AddedFromChecklistSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'A service that is not on the checklist',
    schema: ApiErrorSchema,
  })
  async addSubscriptionsFromChecklist(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(AddFromChecklistRequestSchema) body: AddFromChecklistRequest,
  ): Promise<AddedFromChecklist> {
    return this.checklist.addFrom(access, body);
  }
}
