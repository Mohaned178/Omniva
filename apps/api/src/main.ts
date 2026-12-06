import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiModule } from './api.module.js';
import { configureApi } from './configure-api.js';
import { loadAppConfig } from './platform/config/app-config.js';
import { omnivaLoggerFor } from './platform/logging/logger-for.js';

const config = loadAppConfig(process.env);
const app = await NestFactory.create<NestExpressApplication>(ApiModule.forRoot(config), {
  logger: omnivaLoggerFor(config.errorReports).logger,
});
configureApi(app, config);
await app.listen(config.apiPort);
