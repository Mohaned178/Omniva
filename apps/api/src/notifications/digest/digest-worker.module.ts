import { Module } from '@nestjs/common';
import { CaptureWorkerModule } from '../../capture/capture-worker.module.js';
import { LifeModulesWorkerModule } from '../../life-modules/life-modules-worker.module.js';
import { RecordsWorkerModule } from '../../records/records-worker.module.js';
import { RemindersWorkerModule } from '../../reminders/reminders-worker.module.js';
import { WorkspacesWorkerModule } from '../../workspaces/workspaces-worker.module.js';
import { NotificationsWorkerModule } from '../notifications-worker.module.js';
import { DigestContents } from './digest-contents.js';
import { DigestDeliveries } from './digest-deliveries.js';
import { DigestDueCheck } from './digest-due-check.js';
import { DigestEmails } from './digest-emails.js';

/**
 * Notifications & Digest, worker side: works out each workspace's digest when it is due and
 * sends it (spec E59–E64; ADR 0012).
 */
@Module({
  imports: [
    CaptureWorkerModule,
    LifeModulesWorkerModule,
    NotificationsWorkerModule,
    RecordsWorkerModule,
    RemindersWorkerModule,
    WorkspacesWorkerModule,
  ],
  providers: [DigestContents, DigestDeliveries, DigestDueCheck, DigestEmails],
})
export class DigestWorkerModule {}
