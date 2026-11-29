import {
  BucketAlreadyOwnedByYou,
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Injectable, type OnModuleInit } from '@nestjs/common';
import { Readable } from 'node:stream';
import { AppConfig, type FileStorageConfig } from '../config/app-config.js';
import { FileStorage, type SignedLinkOptions } from './file-storage.js';

const NOT_FOUND_STATUS = 404;

/** The S3 API, which MinIO and Cloudflare R2 both speak (ADR 0017). */
@Injectable()
export class S3FileStorage extends FileStorage implements OnModuleInit {
  private readonly settings: FileStorageConfig;
  private readonly client: S3Client;
  /** Signs links for the address browsers reach; it never connects. */
  private readonly publicClient: S3Client;

  constructor(config: AppConfig) {
    super();
    this.settings = config.fileStorage;
    this.client = clientFor(this.settings, this.settings.endpoint);
    this.publicClient = clientFor(this.settings, this.settings.publicEndpoint);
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

  signedLink(key: string, options: SignedLinkOptions): Promise<string> {
    return getSignedUrl(
      this.publicClient,
      new GetObjectCommand({
        Bucket: this.settings.bucket,
        Key: key,
        ResponseContentType: options.mediaType,
        ResponseContentDisposition: dispositionFor(options),
      }),
      { expiresIn: options.expiresInSeconds },
    );
  }
}

function clientFor(settings: FileStorageConfig, endpoint: string): S3Client {
  return new S3Client({
    endpoint,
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

/** `filename*` carries any name in UTF-8; the plain `filename` is the ASCII fallback. */
function dispositionFor({ disposition, fileName }: SignedLinkOptions): string {
  const asciiName = fileName.replace(/[^\x20-\x7e]|["\\%]/g, '_');
  return `${disposition}; filename="${asciiName}"; filename*=UTF-8''${extendedValueOf(fileName)}`;
}

/**
 * The name percent-encoded as RFC 8187 asks. `encodeURIComponent` leaves `'`, `(`, `)` and `*`
 * as they are, and a `'` ends the charset and language parts of the value.
 */
function extendedValueOf(fileName: string): string {
  return encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}
