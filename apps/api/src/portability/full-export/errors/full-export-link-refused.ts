import { DomainError } from '../../../platform/errors/domain-error.js';

/** A download link that has expired, or was altered or made for another export. */
export class FullExportLinkRefused extends DomainError {
  readonly kind = 'forbidden';
  readonly code = 'FULL_EXPORT_LINK_REFUSED';
}
