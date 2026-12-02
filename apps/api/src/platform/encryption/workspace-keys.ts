import { Injectable } from '@nestjs/common';
import { Clock } from '../clock/clock.js';
import type { DatabaseTransaction } from '../database/database-transaction.js';
import { ScopedDatabase } from '../database/scoped-database.js';
import { KeyHolder } from './key-holder.js';
import { KeyService } from './key-service.js';
import { WorkspaceKeyShredded } from './workspace-key-shredded.js';

/** How long an unwrapped key is reused before the key service is asked again. */
const UNWRAPPED_KEY_LIFE_MS = 5 * 60 * 1000;
/** The most unwrapped keys one process keeps; the oldest goes first. */
const MOST_UNWRAPPED_KEYS = 1000;

interface UnwrappedKey {
  readonly wrapped: Buffer;
  readonly key: Buffer;
  readonly unwrappedAt: number;
}

/**
 * Omniva holding each workspace's key (GLOSSARY.md, Workspace key; ADR 0013): kept wrapped by
 * the master key, made the first time the workspace needs one, and destroyed by
 * Crypto-shredding. The wrapped key is read on every use, so a key shredded by any process is
 * refused at once everywhere; only unwrapping is cached, to spare the key service.
 */
@Injectable()
export class WorkspaceKeys extends KeyHolder {
  private readonly unwrapped = new Map<string, UnwrappedKey>();

  constructor(
    private readonly database: ScopedDatabase,
    private readonly keyService: KeyService,
    private readonly clock: Clock,
  ) {
    super();
  }

  keyFor(workspaceId: string): Promise<Buffer> {
    return this.database.$scopedTransaction({ workspaceId }, (transaction) =>
      this.keyIn(transaction, workspaceId),
    );
  }

  async keyIn(transaction: DatabaseTransaction, workspaceId: string): Promise<Buffer> {
    const wrapped = await this.wrappedKeyIn(transaction, workspaceId);
    const cached = this.unwrapped.get(workspaceId);
    if (cached?.wrapped.equals(wrapped) === true && !this.hasExpired(cached)) return cached.key;
    const key = await this.keyService.unwrap(workspaceId, wrapped);
    this.remember(workspaceId, { wrapped, key, unwrappedAt: this.clock.now().getTime() });
    return key;
  }

  /**
   * Crypto-shredding (GLOSSARY.md): destroys the workspace's key, so its stored files and
   * Sensitive fields can no longer be read, and none is ever made for it again. Copies of the
   * wrapped key in database backups expire with the backup window (spec M142), after which no
   * copy of what it encrypted can be read anywhere. Shredding twice changes nothing.
   */
  async shred(workspaceId: string): Promise<void> {
    const now = this.clock.now();
    await this.database.$scopedTransaction({ workspaceId }, async (transaction) => {
      await transaction.workspaceKey.updateMany({
        where: { workspaceId, shreddedAt: null },
        data: { wrappedKey: null, shreddedAt: now },
      });
      await transaction.workspaceKey.createMany({
        data: [{ workspaceId, wrappedKey: null, createdAt: now, shreddedAt: now }],
        skipDuplicates: true,
      });
    });
    this.unwrapped.delete(workspaceId);
  }

  /** The kept wrapped key, made now if the workspace has none yet. */
  private async wrappedKeyIn(
    transaction: DatabaseTransaction,
    workspaceId: string,
  ): Promise<Buffer> {
    const kept = await this.keptKeyIn(transaction, workspaceId);
    if (kept !== undefined) return wrappedUnlessShredded(kept.wrappedKey);
    const made = await this.keyService.newWorkspaceKey(workspaceId);
    await transaction.workspaceKey.createMany({
      data: [
        { workspaceId, wrappedKey: new Uint8Array(made.wrapped), createdAt: this.clock.now() },
      ],
      skipDuplicates: true,
    });
    // Another request may have made one at the same moment; the key kept is the one to use.
    const settled = await this.keptKeyIn(transaction, workspaceId);
    if (settled === undefined) throw new Error('The new Workspace key was not kept.');
    return wrappedUnlessShredded(settled.wrappedKey);
  }

  private async keptKeyIn(transaction: DatabaseTransaction, workspaceId: string) {
    const kept = await transaction.workspaceKey.findUnique({
      where: { workspaceId },
      select: { wrappedKey: true },
    });
    return kept ?? undefined;
  }

  private hasExpired({ unwrappedAt }: UnwrappedKey): boolean {
    return this.clock.now().getTime() - unwrappedAt > UNWRAPPED_KEY_LIFE_MS;
  }

  private remember(workspaceId: string, key: UnwrappedKey): void {
    this.unwrapped.delete(workspaceId);
    this.unwrapped.set(workspaceId, key);
    if (this.unwrapped.size <= MOST_UNWRAPPED_KEYS) return;
    const [oldest] = this.unwrapped.keys();
    if (oldest !== undefined) this.unwrapped.delete(oldest);
  }
}

function wrappedUnlessShredded(wrappedKey: Uint8Array | null): Buffer {
  if (wrappedKey === null) {
    throw new WorkspaceKeyShredded('This workspace’s data has been deleted and cannot be read.');
  }
  return Buffer.from(wrappedKey);
}
