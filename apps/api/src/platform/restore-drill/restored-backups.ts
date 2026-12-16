import type { BackupManifest } from './backup-manifest.js';

/** A backup restored into a database to be thrown away once checked, with the manifest it came with. */
export interface RestoredBackup {
  readonly connectionString: string;
  readonly manifest: BackupManifest;
  discard(): Promise<void>;
}

/** Restores the newest backup into a throwaway database: on the server, `deploy/restore-drill.sh` does. */
export interface RestoredBackups {
  newest(): Promise<RestoredBackup>;
}
