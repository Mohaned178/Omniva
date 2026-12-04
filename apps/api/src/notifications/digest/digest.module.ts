import { Module } from '@nestjs/common';
import { RecordsModule } from '../../records/records.module.js';
import { DigestController } from './digest.controller.js';
import { DigestSettingsController } from './digest-settings.controller.js';
import { DigestSettingsStore } from './digest-settings-store.js';
import { LatestDigestOfWorkspace } from './latest-digest.js';

/**
 * Notifications & Digest, API side (ADR 0006): how the digest comes, and the latest one in the
 * app. The worker works out and sends each digest (DigestWorkerModule).
 */
@Module({
  imports: [RecordsModule],
  controllers: [DigestController, DigestSettingsController],
  providers: [DigestSettingsStore, LatestDigestOfWorkspace],
})
export class DigestModule {}
