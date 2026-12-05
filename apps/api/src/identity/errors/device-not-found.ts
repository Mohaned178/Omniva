import { DomainError } from '../../platform/errors/domain-error.js';

/** The user is not signed in on a Device with that id. */
export class DeviceNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'DEVICE_NOT_FOUND';
}
