import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorSchema, RecordIdSchema, RecordSchema, type RecordView } from '@omniva/schemas';
import { CurrentWorkspace } from '../../identity/current-workspace.decorator.js';
import { RequiresRole } from '../../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ApiSchemaParam } from '../../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../../platform/http/api-zod-response.js';
import { TaskLibrary } from './task-library.js';

const RECORD_ID_PARAM = 'recordId';

const NOT_FOUND_RESPONSE = {
  status: HttpStatus.NOT_FOUND,
  description: 'No such record in the workspace',
  schema: ApiErrorSchema,
} as const;

const NOT_A_TASK_RESPONSE = {
  status: HttpStatus.CONFLICT,
  description: 'The record is not a Task',
  schema: ApiErrorSchema,
} as const;

/** Tasks in a workspace: marking them done and open again. */
@ApiTags('tasks')
@Controller('workspaces/:workspaceId/records')
export class TasksController {
  constructor(private readonly tasks: TaskLibrary) {}

  @Post(`:${RECORD_ID_PARAM}/done`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'markTaskDone',
    summary: 'Mark a Task done; a repeating Task moves on to its next due date and stays open',
  })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The Task', schema: RecordSchema })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_A_TASK_RESPONSE)
  async markTaskDone(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordView> {
    return this.tasks.markDone(access, recordId);
  }

  @Post(`:${RECORD_ID_PARAM}/reopen`)
  @HttpCode(HttpStatus.OK)
  @RequiresRole('editor')
  @ApiOperation({ operationId: 'reopenTask', summary: 'Bring a done Task back to open' })
  @ApiSchemaParam(RECORD_ID_PARAM, RecordIdSchema)
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The Task', schema: RecordSchema })
  @ApiZodResponse(NOT_FOUND_RESPONSE)
  @ApiZodResponse(NOT_A_TASK_RESPONSE)
  async reopenTask(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(RECORD_ID_PARAM) recordId: string,
  ): Promise<RecordView> {
    return this.tasks.reopen(access, recordId);
  }
}
