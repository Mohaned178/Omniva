/** Where every object of the workspace's is kept in object storage, so all can go at once. */
export function workspaceObjectPrefix(workspaceId: string): string {
  return `workspaces/${workspaceId}/`;
}
