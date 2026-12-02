import { KMSClient } from '@aws-sdk/client-kms';
import type { KeyServiceConfig } from '../config/app-config.js';
import { AwsKmsKeyService } from './aws-kms-key-service.js';
import type { KeyService } from './key-service.js';
import { LocalKeyService } from './local-key-service.js';

/** The key service the configuration names: AWS KMS where deployed, the local fake otherwise. */
export function keyServiceFor(config: KeyServiceConfig): KeyService {
  switch (config.kind) {
    case 'aws-kms':
      return new AwsKmsKeyService(new KMSClient({ region: config.region }), config.keyId);
    case 'local':
      return new LocalKeyService(config.masterKey);
    default:
      return config satisfies never;
  }
}
