import { Global, Module } from '@nestjs/common';
import { FilesModule } from '../files/files.module.js';
import { RecordsModule } from '../records/records.module.js';
import { WorkspaceTimeZone } from '../records/workspace-time-zone.js';
import { PersonalWorkspaces } from './personal-workspaces.js';
import { WorkspaceDeletion } from './workspace-deletion.js';
import { WorkspaceMembers } from './workspace-members.js';
import { WorkspaceSettingsController } from './workspace-settings.controller.js';
import { WorkspaceMainCurrency } from './workspace-main-currency.js';
import { WorkspaceNotificationTimes } from './workspace-notification-times.js';
import { WorkspaceSettingsStore } from './workspace-settings-store.js';
import { WorkspaceView } from './workspace-view.js';
import { WorkspacesController } from './workspaces.controller.js';

/**
 * Workspaces & Membership (ADR 0002, ADR 0006). Global so that it can answer Records'
 * `WorkspaceTimeZone` port, which Records cannot import this module for.
 */
@Global()
@Module({
  imports: [FilesModule, RecordsModule],
  controllers: [WorkspacesController, WorkspaceSettingsController],
  providers: [
    PersonalWorkspaces,
    WorkspaceDeletion,
    WorkspaceMainCurrency,
    WorkspaceMembers,
    WorkspaceNotificationTimes,
    { provide: WorkspaceTimeZone, useExisting: WorkspaceNotificationTimes },
    WorkspaceSettingsStore,
    WorkspaceView,
  ],
  exports: [
    PersonalWorkspaces,
    WorkspaceDeletion,
    WorkspaceMainCurrency,
    WorkspaceMembers,
    WorkspaceNotificationTimes,
    WorkspaceTimeZone,
  ],
})
export class WorkspacesModule {}
