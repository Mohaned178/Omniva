import { randomUUID } from 'node:crypto';
import { workspaceObjectPrefix } from './workspace-object-prefix.js';

/**
 * A new, random key for a file's bytes in object storage. It is never derived from the file's
 * name or owner, so the key reveals nothing; it sits under the workspace to keep one
 * workspace's objects together.
 */
export function newObjectKey(workspaceId: string): string {
  return `${workspaceObjectPrefix(workspaceId)}${randomUUID()}`;
}
