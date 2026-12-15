import { readFile } from 'node:fs/promises';
import { BackupManifestSchema } from './backup-manifest.js';
import type { RestoredBackup, RestoredBackups } from './restored-backups.js';

/**
 * The newest backup as `deploy/restore-drill.sh` has already restored it on the server: the
 * script downloads, checks and decrypts the backup, restores it into a throwaway PostgreSQL
 * container, and starts this check against it. So this only reads the manifest it left, and
 * leaves throwing the container away to the script, which always does.
 */
export class PreparedRestoredBackups implements RestoredBackups {
  constructor(
    private readonly connectionString: string,
    private readonly manifestFile: string,
  ) {}

  async newest(): Promise<RestoredBackup> {
    const manifest = BackupManifestSchema.parse(
      JSON.parse(await readFile(this.manifestFile, 'utf8')),
    );
    return {
      connectionString: this.connectionString,
      manifest,
      discard: () => Promise.resolve(),
    };
  }
}
