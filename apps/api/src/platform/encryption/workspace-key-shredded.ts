import { DomainError } from '../errors/domain-error.js';

/** The workspace's key was destroyed, so what it encrypted can never be read again. */
export class WorkspaceKeyShredded extends DomainError {
  readonly kind = 'gone';
  readonly code = 'WORKSPACE_KEY_SHREDDED';
}
