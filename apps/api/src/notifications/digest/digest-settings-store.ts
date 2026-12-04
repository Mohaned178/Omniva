import { Injectable } from '@nestjs/common';
import type { DigestSettings, UpdateDigestSettingsRequest } from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';

const DIGEST_SETTING_COLUMNS = {
  digestCadence: true,
  digestSuggestsConnections: true,
  digestSaysWhenQuiet: true,
} as const;

/** A member reading and choosing how the workspace's digest comes (spec E59, E62, E64). */
@Injectable()
export class DigestSettingsStore {
  constructor(private readonly database: ScopedDatabase) {}

  async read(access: WorkspaceAccess): Promise<DigestSettings> {
    const stored = await this.database.$scopedTransaction(access, (tx) =>
      tx.workspace.findUniqueOrThrow({
        where: { id: access.workspaceId },
        select: DIGEST_SETTING_COLUMNS,
      }),
    );
    return settingsOf(stored);
  }

  async update(
    access: WorkspaceAccess,
    { cadence, suggestsConnections, saysWhenQuiet }: UpdateDigestSettingsRequest,
  ): Promise<DigestSettings> {
    const stored = await this.database.$scopedTransaction(access, (tx) =>
      tx.workspace.update({
        where: { id: access.workspaceId },
        data: {
          digestCadence: cadence,
          digestSuggestsConnections: suggestsConnections,
          digestSaysWhenQuiet: saysWhenQuiet,
        },
        select: DIGEST_SETTING_COLUMNS,
      }),
    );
    return settingsOf(stored);
  }
}

function settingsOf(stored: {
  readonly digestCadence: DigestSettings['cadence'];
  readonly digestSuggestsConnections: boolean;
  readonly digestSaysWhenQuiet: boolean;
}): DigestSettings {
  return {
    cadence: stored.digestCadence,
    suggestsConnections: stored.digestSuggestsConnections,
    saysWhenQuiet: stored.digestSaysWhenQuiet,
  };
}
