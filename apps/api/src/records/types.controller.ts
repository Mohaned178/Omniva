import { Controller, Get, Header, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  ApiErrorSchema,
  CustomTypeRequestSchema,
  TypeDefinitionSchema,
  TypeListSchema,
  type CustomTypeRequest,
  type TypeDefinition,
  type TypeList,
} from '@omniva/schemas';
import { CurrentWorkspace } from '../identity/current-workspace.decorator.js';
import { RequiresRole } from '../identity/requires-role.decorator.js';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import { ApiZodResponse } from '../platform/http/api-zod-response.js';
import { ApiZodBody, ZodBody } from '../platform/http/zod-body.js';
import { WorkspaceTypes } from './workspace-types.js';

/**
 * The Types a workspace can create records of: the built-in ones every workspace has, and the
 * custom ones it made itself (ADR 0011).
 */
@ApiTags('records')
@Controller('workspaces/:workspaceId/types')
export class TypesController {
  constructor(private readonly types: WorkspaceTypes) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequiresRole('viewer')
  @ApiOperation({ operationId: 'listTypes', summary: 'The Types records can be created from' })
  @ApiZodResponse({ status: HttpStatus.OK, description: 'The Types', schema: TypeListSchema })
  async listTypes(@CurrentWorkspace() access: WorkspaceAccess): Promise<TypeList> {
    return { types: [...(await this.types.list(access))] };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @RequiresRole('editor')
  @ApiOperation({
    operationId: 'createCustomType',
    summary: 'Make a Type of the workspace’s own, in a module or the general area',
  })
  @ApiZodBody(CustomTypeRequestSchema)
  @ApiZodResponse({
    status: HttpStatus.CREATED,
    description: 'The new Type',
    schema: TypeDefinitionSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.BAD_REQUEST,
    description: 'Invalid input, such as a Key date that is not a date',
    schema: ApiErrorSchema,
  })
  @ApiZodResponse({
    status: HttpStatus.CONFLICT,
    description: 'The workspace or the built-in Types already have a Type with this name',
    schema: ApiErrorSchema,
  })
  async createCustomType(
    @CurrentWorkspace() access: WorkspaceAccess,
    @ZodBody(CustomTypeRequestSchema) body: CustomTypeRequest,
  ): Promise<TypeDefinition> {
    return this.types.createCustom(access, body);
  }
}
