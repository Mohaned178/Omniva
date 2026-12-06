import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { loadAppConfig } from './platform/config/app-config.js';
import { omnivaLoggerFor } from './platform/logging/logger-for.js';
import { WorkerModule } from './worker.module.js';

const config = loadAppConfig(process.env);
const worker = await NestFactory.createApplicationContext(WorkerModule.forRoot(config), {
  logger: omnivaLoggerFor(config.errorReports).logger,
});
worker.enableShutdownHooks();
await worker.init();
