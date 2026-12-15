import { type DynamicModule, Global, Module } from '@nestjs/common';
import { LoggedOperationalAlerts } from './alerts/logged-operational-alerts.js';
import { OperationalAlerts } from './alerts/operational-alerts.js';
import { RedisClient } from './cache/redis-client.js';
import { Clock } from './clock/clock.js';
import { SystemClock } from './clock/system-clock.js';
import { AppConfig } from './config/app-config.js';
import { DatabaseClient } from './database/database-client.js';
import { ScopedDatabase } from './database/scoped-database.js';
import { withWorkspaceScoping } from './database/workspace-scoping.js';
import { CountedEmailSender } from './email/counted-email-sender.js';
import { EmailSender } from './email/email-sender.js';
import { SentEmails } from './email/sent-emails.js';
import { SmtpEmailSender } from './email/smtp-email-sender.js';
import { JobQueue } from './jobs/job-queue.js';
import { ProductEvents } from './measurement/product-events.js';
import { RateLimiter } from './rate-limits/rate-limiter.js';
import { ExchangeRateCache } from './rates/exchange-rate-cache.js';
import { ExchangeRateSource } from './rates/exchange-rate-source.js';
import { FrankfurterExchangeRateSource } from './rates/frankfurter-exchange-rate-source.js';
import { ClamdScanner } from './scanning/clamd-scanner.js';
import { MalwareScanner } from './scanning/malware-scanner.js';
import { FileStorage } from './storage/file-storage.js';
import { fileStorageFor } from './storage/file-storage-for.js';
import { EncryptedFileStorage } from './storage/encrypted-file-storage.js';
import { KeyHolder } from './encryption/key-holder.js';
import { KeyService } from './encryption/key-service.js';
import { keyServiceFor } from './encryption/key-service-for.js';
import { WorkspaceKeys } from './encryption/workspace-keys.js';
import { PROCESS_ROLE, type ProcessRole } from './process-role.js';

export interface PlatformOptions {
  readonly config: AppConfig;
  readonly role: ProcessRole;
}

/**
 * Infrastructure shared by every capability module: config, clock, database, Redis, jobs,
 * email, file storage and its encryption, malware scanning, operational alerts and Product events.
 */
@Global()
@Module({})
export class PlatformModule {
  static forRoot({ config, role }: PlatformOptions): DynamicModule {
    return {
      module: PlatformModule,
      providers: [
        { provide: AppConfig, useValue: config },
        { provide: PROCESS_ROLE, useValue: role },
        { provide: Clock, useClass: SystemClock },
        DatabaseClient,
        {
          provide: ScopedDatabase,
          useFactory: (database: DatabaseClient): ScopedDatabase => withWorkspaceScoping(database),
          inject: [DatabaseClient],
        },
        RedisClient,
        JobQueue,
        SmtpEmailSender,
        SentEmails,
        { provide: EmailSender, useClass: CountedEmailSender },
        { provide: OperationalAlerts, useClass: LoggedOperationalAlerts },
        { provide: FileStorage, useFactory: () => fileStorageFor(config.fileStorage) },
        { provide: KeyService, useFactory: () => keyServiceFor(config.keyService) },
        WorkspaceKeys,
        { provide: KeyHolder, useExisting: WorkspaceKeys },
        EncryptedFileStorage,
        { provide: MalwareScanner, useClass: ClamdScanner },
        { provide: ExchangeRateSource, useClass: FrankfurterExchangeRateSource },
        ExchangeRateCache,
        RateLimiter,
        ProductEvents,
      ],
      exports: [
        AppConfig,
        Clock,
        DatabaseClient,
        ScopedDatabase,
        RedisClient,
        JobQueue,
        EmailSender,
        SentEmails,
        OperationalAlerts,
        FileStorage,
        KeyHolder,
        WorkspaceKeys,
        EncryptedFileStorage,
        MalwareScanner,
        ExchangeRateSource,
        ExchangeRateCache,
        RateLimiter,
        ProductEvents,
      ],
    };
  }
}
