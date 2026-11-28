import { Module } from '@nestjs/common';
import { RecordsModule } from '../records/records.module.js';
import { PersonalWorkspaces } from './personal-workspaces.js';
import { WorkspaceMembers } from './workspace-members.js';
import { WorkspaceSettingsController } from './workspace-settings.controller.js';
import { WorkspaceNotificationTimes } from './workspace-notification-times.js';
import { WorkspaceSettingsStore } from './workspace-settings-store.js';
import { WorkspaceView } from './workspace-view.js';
import { WorkspacesController } from './workspaces.controller.js';

/** Workspaces & Membership (ADR 0002, ADR 0006). */
@Module({
  imports: [RecordsModule],
  controllers: [WorkspacesController, WorkspaceSettingsController],
  providers: [
    PersonalWorkspaces,
    WorkspaceMembers,
    WorkspaceNotificationTimes,
    WorkspaceSettingsStore,
    WorkspaceView,
  ],
  exports: [PersonalWorkspaces, WorkspaceMembers, WorkspaceNotificationTimes],
})
export class WorkspacesModule {}
