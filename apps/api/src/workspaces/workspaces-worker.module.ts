import { Module } from '@nestjs/common';
import { WorkspaceMembers } from './workspace-members.js';
import { WorkspaceNotificationTimes } from './workspace-notification-times.js';

/** Workspaces & Membership, worker side: who belongs to each workspace, and when to notify them. */
@Module({
  providers: [WorkspaceMembers, WorkspaceNotificationTimes],
  exports: [WorkspaceMembers, WorkspaceNotificationTimes],
})
export class WorkspacesWorkerModule {}
