import { Injectable } from '@nestjs/common';
import { TypeDefinitionSchema, type CustomTypeRequest, type TypeDefinition } from '@omniva/schemas';
import type { WorkspaceAccess } from '../identity/workspace-access.js';
import type { DatabaseTransaction } from '../platform/database/database-transaction.js';
import { ScopedDatabase } from '../platform/database/scoped-database.js';
import { customTypeDefinitionOf, newCustomTypeKey } from './custom-type-definition.js';
import { TypeNameTaken } from './errors/type-name-taken.js';
import { TypeCatalog } from './type-catalog.js';
import { isTypeNameTaken } from './type-name-rule.js';

/**
 * The Types one workspace can make records of: the built-in ones every workspace has and the
 * custom ones it made itself, stored as data in the same definition shape (ADR 0011).
 */
@Injectable()
export class WorkspaceTypes {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly catalog: TypeCatalog,
  ) {}

  /** Every Type of the workspace: built-in first, then its own in the order it made them. */
  async list(access: WorkspaceAccess): Promise<readonly TypeDefinition[]> {
    const custom = await this.database.$scopedTransaction(access, (transaction) =>
      transaction.customType.findMany({
        where: { workspaceId: access.workspaceId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: { definition: true },
      }),
    );
    return [
      ...this.catalog.all(),
      ...custom.map(({ definition }) => TypeDefinitionSchema.parse(definition)),
    ];
  }

  /** The Type with this key in the workspace, inside the caller's scoped transaction. */
  async find(
    transaction: DatabaseTransaction,
    workspaceId: string,
    typeKey: string,
  ): Promise<TypeDefinition | undefined> {
    const builtIn = this.catalog.find(typeKey);
    if (builtIn) return builtIn;
    const custom = await transaction.customType.findFirst({
      where: { workspaceId, key: typeKey },
      select: { definition: true },
    });
    return custom ? TypeDefinitionSchema.parse(custom.definition) : undefined;
  }

  /**
   * Makes a custom Type for the workspace; its records can be created at once. The name must be
   * new: the check runs under a lock on the workspace, so two Types made at the same moment
   * cannot both pass it.
   */
  async createCustom(access: WorkspaceAccess, request: CustomTypeRequest): Promise<TypeDefinition> {
    const definition = customTypeDefinitionOf(request, newCustomTypeKey());
    await this.database.$scopedTransaction(access, async (transaction) => {
      await transaction.$executeRaw`
        SELECT pg_advisory_xact_lock(hashtextextended(${`custom-type-names:${access.workspaceId}`}, 0))
      `;
      const existing = await transaction.customType.findMany({
        where: { workspaceId: access.workspaceId },
        select: { definition: true },
      });
      const custom = existing.map(({ definition: stored }) => TypeDefinitionSchema.parse(stored));
      if (isTypeNameTaken(request.name, custom)) throw new TypeNameTaken();
      await transaction.customType.create({
        data: { workspaceId: access.workspaceId, key: definition.key, definition },
        select: { id: true },
      });
    });
    return definition;
  }
}
