import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Inside the project and git-ignored, so a test run never writes outside the repository. */
const TEST_STORAGE_ROOT = fileURLToPath(new URL('../../../.test-storage', import.meta.url));

/** A new empty directory for a disk file store to keep files in. */
export async function newTestStorageDirectory(): Promise<string> {
  await mkdir(TEST_STORAGE_ROOT, { recursive: true });
  return mkdtemp(join(TEST_STORAGE_ROOT, 'files-'));
}

export async function removeTestStorageDirectory(directory: string): Promise<void> {
  await rm(directory, { recursive: true, force: true });
}
