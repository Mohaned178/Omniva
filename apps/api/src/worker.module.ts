import { type DynamicModule, Module } from '@nestjs/common';
import { AutomationWorkerModule } from './automation/automation-worker.module.js';
import { CaptureWorkerModule } from './capture/capture-worker.module.js';
import { FinanceWorkerModule } from './life-modules/finance/finance-worker.module.js';
import { DigestWorkerModule } from './notifications/digest/digest-worker.module.js';
import { FilesWorkerModule } from './files/files-worker.module.js';
import { HealthProbeWorkerModule } from './health/health-probe-worker.module.js';
import { IdentityWorkerModule } from './identity/identity-worker.module.js';
import type { AppConfig } from './platform/config/app-config.js';
import { PlatformModule } from './platform/platform.module.js';
import { PortabilityWorkerModule } from './portability/portability-worker.module.js';
import { RecordsWorkerModule } from './records/records-worker.module.js';
import { RemindersWorkerModule } from './reminders/reminders-worker.module.js';

/** The worker process: the same codebase, running background jobs (ADR 0006, ADR 0015). */
@Module({})
export class WorkerModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: WorkerModule,
      imports: [
        PlatformModule.forRoot({ config, role: 'worker' }),
        HealthProbeWorkerModule,
        IdentityWorkerModule,
        CaptureWorkerModule,
        RecordsWorkerModule,
        FilesWorkerModule,
        RemindersWorkerModule,
        DigestWorkerModule,
        AutomationWorkerModule,
        FinanceWorkerModule,
        PortabilityWorkerModule,
      ],
    };
  }
}
