import { z } from 'zod';
import { rotateMasterKey } from './rotate-master-key.js';

const MASTER_KEY_BYTES = 32;

const MasterKeySchema = z
  .string()
  .transform((value) => Buffer.from(value, 'base64'))
  .refine((key) => key.length === MASTER_KEY_BYTES, { error: 'must be 32 bytes, in base64' });

/** What the runbook's "Rotate the master key" gives it: the database and both master keys. */
const RotationEnvironmentSchema = z.object({
  DATABASE_URL: z.url(),
  OLD_LOCAL_MASTER_KEY: MasterKeySchema,
  LOCAL_MASTER_KEY: MasterKeySchema,
});

/**
 * Rotates the master key once: `docker compose run --rm --no-deps -e OLD_LOCAL_MASTER_KEY api
 * node dist/platform/encryption/run-rotate-master-key.js`, with the API and the worker stopped.
 * Prints counts and the ids of any workspace it could not rotate, never a key. Exits non-zero
 * if any could not be, and is safe to run again.
 */
async function main(): Promise<void> {
  const environment = RotationEnvironmentSchema.parse(process.env);
  if (environment.OLD_LOCAL_MASTER_KEY.equals(environment.LOCAL_MASTER_KEY)) {
    console.error('OLD_LOCAL_MASTER_KEY and LOCAL_MASTER_KEY are the same key: nothing to rotate.');
    process.exitCode = 1;
    return;
  }
  const report = await rotateMasterKey({
    connectionString: environment.DATABASE_URL,
    oldKey: environment.OLD_LOCAL_MASTER_KEY,
    newKey: environment.LOCAL_MASTER_KEY,
  });
  console.log(
    `rewrapped ${String(report.rewrapped)}, already rotated ${String(report.alreadyRotated)}, shredded ${String(report.shredded)}, failed ${String(report.failed.length)}`,
  );
  for (const workspaceId of report.failed) console.log(`failed: workspace ${workspaceId}`);
  process.exitCode = report.failed.length === 0 ? 0 : 1;
}

await main();
