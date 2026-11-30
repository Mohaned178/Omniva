import { Module } from '@nestjs/common';
import { ExchangeRateRefreshJob } from './exchange-rate-refresh-job.js';

/** Finance, worker side: keeps the published exchange rates the API converts with fresh. */
@Module({ providers: [ExchangeRateRefreshJob], exports: [ExchangeRateRefreshJob] })
export class FinanceWorkerModule {}
