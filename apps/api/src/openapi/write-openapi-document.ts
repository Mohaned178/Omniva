import 'reflect-metadata';
import { writeFile } from 'node:fs/promises';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ApiModule } from '../api.module.js';
import { configureApi } from '../configure-api.js';
import { loadAppConfig } from '../platform/config/app-config.js';
import { buildOpenApiDocument } from './build-openapi-document.js';

const OUTPUT_FILE = new URL('../../openapi.json', import.meta.url);

// The document is built from route metadata alone. The app is never initialised, so these
// placeholder addresses are never connected to.
const config = loadAppConfig({
  DATABASE_URL: 'postgresql://openapi@localhost/unused',
  REDIS_URL: 'redis://localhost/unused',
  WEB_ORIGIN: 'http://localhost',
  API_PUBLIC_URL: 'http://localhost',
  SMTP_URL: 'smtp://localhost',
  AUTH_SECRET: 'openapi-generation-placeholder-secret-never-used',
  FILE_STORAGE_ENDPOINT: 'http://localhost',
  FILE_STORAGE_BUCKET: 'unused',
  FILE_STORAGE_ACCESS_KEY_ID: 'unused',
  FILE_STORAGE_SECRET_ACCESS_KEY: 'unused',
  LOCAL_MASTER_KEY: Buffer.alloc(32).toString('base64'),
  CLAMAV_HOST: 'localhost',
});
const app = await NestFactory.create<NestExpressApplication>(ApiModule.forRoot(config), {
  logger: false,
});
configureApi(app, config);
await writeFile(OUTPUT_FILE, `${JSON.stringify(buildOpenApiDocument(app), null, 2)}\n`);
