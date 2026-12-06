import {
  BucketAlreadyOwnedByYou,
  CreateBucketCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Readable } from 'node:stream';
import { AppConfig, type FileStorageConfig } from '../config/app-config.js';
import { FileStorage } from './file-storage.js';

const NOT_FOUND_STATUS = 404;

/** The S3 API, which MinIO and Cloudflare R2 both speak (ADR 0017). */
@Injectable()
export class S3FileStorage extends FileStorage implements OnModuleInit {
  private readonly settings: FileStorageConfig;
  private readonly client: S3Client;

  constructor(config: AppConfig) {
    super();
    this.settings = config.fileStorage;
    this.client = clientFor(this.settings);
  }

  /** Makes the bucket on first start where the storage allows it, as local MinIO starts empty. */
  async onModuleInit(): Promise<void> {
    const Bucket = this.settings.bucket;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket }));
    } catch (error) {
      if (!isNotFound(error)) throw error;
      await this.client.send(new CreateBucketCommand({ Bucket })).catch(ignoreBucketAlreadyMade);
    }
  }

  async put(key: string, body: Readable, sizeBytes: number): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.settings.bucket,
        Key: key,
        Body: body,
        ContentLength: sizeBytes,
      }),
    );
  }

  async read(key: string): Promise<Readable> {
    const { Body } = await this.client.send(
      new GetObjectCommand({ Bucket: this.settings.bucket, Key: key }),
    );
    if (!(Body instanceof Readable)) throw new Error('The storage returned no object stream.');
    return Body;
  }

  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.settings.bucket, Key: key }));
  }

  /** Lists a page of the prefix's objects at a time and deletes it, until none are left. */
  async removeAllUnder(prefix: string): Promise<void> {
    const Bucket = this.settings.bucket;
    for (;;) {
      const { Contents = [] } = await this.client.send(
        new ListObjectsV2Command({ Bucket, Prefix: prefix }),
      );
      const keys = Contents.flatMap(({ Key }) => (Key === undefined ? [] : [{ Key }]));
      if (keys.length === 0) return;
      const { Errors = [] } = await this.client.send(
        new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys, Quiet: true } }),
      );
      // Listing the same objects again would never end; the job is retried instead.
      if (Errors.length > 0) throw new Error(`${String(Errors.length)} objects were not removed.`);
    }
  }
}

function clientFor(settings: FileStorageConfig): S3Client {
  return new S3Client({
    endpoint: settings.endpoint,
    region: settings.region,
    // MinIO serves buckets under the path, not as a subdomain.
    forcePathStyle: true,
    credentials: {
      accessKeyId: settings.accessKeyId,
      secretAccessKey: settings.secretAccessKey,
    },
    // The SDK's default checksum headers are not understood by every S3-compatible server.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

/** The API and the worker start together and may both make the bucket. */
function ignoreBucketAlreadyMade(error: unknown): void {
  if (!(error instanceof BucketAlreadyOwnedByYou)) throw error;
}

function isNotFound(error: unknown): boolean {
  return error instanceof S3ServiceException && error.$metadata.httpStatusCode === NOT_FOUND_STATUS;
}
