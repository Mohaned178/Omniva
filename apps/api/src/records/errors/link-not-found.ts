import { DomainError } from '../../platform/errors/domain-error.js';

/** No such link on this record in the workspace; another workspace's looks the same. */
export class LinkNotFound extends DomainError {
  readonly kind = 'not-found';
  readonly code = 'LINK_NOT_FOUND';
}
