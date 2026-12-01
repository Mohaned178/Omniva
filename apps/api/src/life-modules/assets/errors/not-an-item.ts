import { DomainError } from '../../../platform/errors/domain-error.js';

/** The record is not an Item, so what was asked of an Item does not apply to it. */
export class NotAnItem extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'NOT_AN_ITEM';
}
