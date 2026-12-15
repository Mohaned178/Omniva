import { Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  FindDateTaskRequestSchema,
  FindDateTaskSchema,
  type FindDateTask,
  type FindDateTaskRequest,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../../platform/http/zod-body.js';
import { FindDateTasks } from './find-date-tasks.js';

/** The Task to find a Key date the user marked missing. */
@ApiTags('key-dates')
@Controller('workspaces/:workspaceId/key-dates')
export class FindDateTasksController {
  constructor(private readonly findDateTasks: FindDateTasks) {}

  @Post('find-task')
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'makeFindDateTask',
    summary:
      'Make the Task that finds a missing Key date and link it to the record, or return the open one made before',
  })
  @ApiZodBody(FindDateTaskRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The open Task, and whether it was made now',
    schema: FindDateTaskSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such record in the workspace',
    schema: ApiErrorSchema,
  })
  async makeFindDateTask(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(FindDateTaskRequestSchema) body: FindDateTaskRequest,
  ): Promise<FindDateTask> {
    return this.findDateTasks.openFor(access, body);
  }
}
