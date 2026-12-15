import type { FileStorageConfig } from '../config/app-config.js';
import { DiskFileStorage } from './disk-file-storage.js';
import type { FileStorage } from './file-storage.js';
import { S3FileStorage } from './s3-file-storage.js';

/** The file store the configuration names: the server's disk, or S3-compatible object storage. */
export function fileStorageFor(config: FileStorageConfig): FileStorage {
  switch (config.kind) {
    case 'disk':
      return new DiskFileStorage(config.directory);
    case 's3':
      return new S3FileStorage(config);
    default:
      return config satisfies never;
  }
}
