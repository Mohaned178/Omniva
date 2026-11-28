import { Module } from '@nestjs/common';
import { WorkspaceMembers } from './workspace-members.js';
import { WorkspaceSettingsStore } from './workspace-settings-store.js';

/** Workspaces & Membership, worker side: who belongs to each workspace, and when to notify them. */
@Module({
  providers: [WorkspaceMembers, WorkspaceSettingsStore],
  exports: [WorkspaceMembers, WorkspaceSettingsStore],
})
export class WorkspacesWorkerModule {}
