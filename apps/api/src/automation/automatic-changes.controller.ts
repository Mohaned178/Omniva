import { Controller, HttpCode, HttpStatus, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  AutomaticChangeIdSchema,
  RecordSchema,
  type RecordView,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiSchemaParam } from '../platform/http/api-schema-param.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { AutomaticChangeUndo } from './automatic-change-undo.js';
import { UNDO_MINIMUM_ROLE } from './undo-minimum-role.js';

const AUTOMATIC_CHANGE_ID_PARAM = 'automaticChangeId';

/** The changes Omniva made to records on its own (GLOSSARY.md, Automatic change). */
@ApiTags('automatic-changes')
@Controller(`workspaces/:workspaceId/automatic-changes/:${AUTOMATIC_CHANGE_ID_PARAM}`)
export class AutomaticChangesController {
  constructor(private readonly undoing: AutomaticChangeUndo) {}

  @Post('undo')
  @HttpCode(HttpStatus.OK)
  @RequiresRole(UNDO_MINIMUM_ROLE)
  @ApiOperation({
    operationId: 'undoAutomaticChange',
    summary: 'Undo a change Omniva made on its own, such as a renewal it rolled forward',
  })
  @ApiSchemaParam(AUTOMATIC_CHANGE_ID_PARAM, AutomaticChangeIdSchema)
  @ApiZodResponse({
    status: HttpStatus.OK,
    description: 'The record, as it was before the change',
    schema: RecordSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.NOT_FOUND,
    description: 'No such automatic change in the workspace',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The change was undone already, or the record has been changed since',
    schema: ApiErrorSchema,
  })
  async undoAutomaticChange(
    @CurrentWorkspace() access: WorkspaceAccess,
    @Param(AUTOMATIC_CHANGE_ID_PARAM) automaticChangeId: string,
  ): Promise<RecordView> {
    return this.undoing.undo(access, automaticChangeId);
  }
}
