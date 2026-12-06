import { type DynamicModule, Module } from '@nestjs/common';
import { ActivityModule } from './activity/activity.module.js';
import { AutomationModule } from './automation/automation.module.js';
import { CaptureModule } from './capture/capture.module.js';
import { FilesModule } from './files/files.module.js';
import { HealthModule } from './health/health.module.js';
import { IdentityModule } from './identity/identity.module.js';
import { InsightsModule } from './insights/insights.module.js';
import { LifeModulesModule } from './life-modules/life-modules.module.js';
import { MeasurementModule } from './measurement/measurement.module.js';
import { DigestModule } from './notifications/digest/digest.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import type { AppConfig } from './platform/config/app-config.js';
import { PlatformModule } from './platform/platform.module.js';
import { RecordsModule } from './records/records.module.js';
import { PortabilityModule } from './portability/portability.module.js';
import { OverviewModule } from './overview/overview.module.js';
import { SearchModule } from './search/search.module.js';
import { RemindersModule } from './reminders/reminders.module.js';

/** The HTTP API process. */
@Module({})
export class ApiModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: ApiModule,
      imports: [
        PlatformModule.forRoot({ config, role: 'api' }),
        IdentityModule,
        HealthModule,
        RecordsModule,
        FilesModule,
        CaptureModule,
        OverviewModule,
        SearchModule,
        ActivityModule,
        RemindersModule,
        LifeModulesModule,
        InsightsModule,
        NotificationsModule,
        DigestModule,
        AutomationModule,
        PortabilityModule,
        MeasurementModule,
      ],
    };
  }
}
