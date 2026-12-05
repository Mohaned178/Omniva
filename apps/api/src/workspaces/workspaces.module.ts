import { Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { RecordsModule } from '../records/records.module.js';
import { PersonalWorkspaces } from './personal-workspaces.js';
import { WorkspaceDeletion } from './workspace-deletion.js';
import { WorkspaceMembers } from './workspace-members.js';
import { WorkspaceSettingsController } from './workspace-settings.controller.js';
import { WorkspaceMainCurrency } from './workspace-main-currency.js';
import { WorkspaceNotificationTimes } from './workspace-notification-times.js';
import { WorkspaceSettingsStore } from './workspace-settings-store.js';
import { WorkspaceView } from './workspace-view.js';
import { WorkspacesController } from './workspaces.controller.js';

/** Workspaces & Membership (ADR 0002, ADR 0006). */
@Module({
  imports: [FilesModule, RecordsModule],
  controllers: [WorkspacesController, WorkspaceSettingsController],
  providers: [
    PersonalWorkspaces,
    WorkspaceDeletion,
    WorkspaceMainCurrency,
    WorkspaceMembers,
    WorkspaceNotificationTimes,
    WorkspaceSettingsStore,
    WorkspaceView,
  ],
  exports: [
    PersonalWorkspaces,
    WorkspaceDeletion,
    WorkspaceMainCurrency,
    WorkspaceMembers,
    WorkspaceNotificationTimes,
  ],
})
export class WorkspacesModule {}
