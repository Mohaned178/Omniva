import { randomUUID } from 'node:crypto';

/** Where every object of the workspace's is kept in object storage, so all can go at once. */
export function workspaceObjectPrefix(workspaceId: string): string {
  return `workspaces/${workspaceId}/`;
}

/**
 * A new, random key for a file's bytes in object storage. It is never derived from the file's
 * name or owner, so the key reveals nothing; it sits under the workspace to keep one
 * workspace's objects together.
 */
export function newObjectKey(workspaceId: string): string {
  return `${workspaceObjectPrefix(workspaceId)}${randomUUID()}`;
}
