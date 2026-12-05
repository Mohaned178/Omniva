import { DomainError } from '../../platform/errors/domain-error.js';

/**
 * The record's links are not the ones the user was shown before deleting it, so deleting it
 * now would take a link away unseen (GLOSSARY.md, Deletion). Show the links again.
 */
export class LinksChangedSinceShown extends DomainError {
  readonly kind = 'conflict';
  readonly code = 'LINKS_CHANGED_SINCE_SHOWN';
}
