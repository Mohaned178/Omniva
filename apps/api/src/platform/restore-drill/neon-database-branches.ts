import { setTimeout as delay } from 'node:timers/promises';
import type { DatabaseBranches, RestoredDatabase } from './database-branches.js';

const NEON_API = 'https://console.neon.tech/api/v2';
const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_TIMEOUT_MS = 10 * 60_000;
/** The only status Neon documents for an operation that is done. */
const FINISHED = 'finished';
const FAILED = new Set(['failed', 'error', 'cancelled', 'cancelling']);

export interface NeonOptions {
  /** A Neon API key, held only in the managed secrets store. */
  readonly apiKey: string;
  readonly projectId: string;
  /** The database and role to connect to in the restored branch. */
  readonly databaseName: string;
  readonly roleName: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly pollIntervalMs?: number;
  readonly timeoutMs?: number;
}

interface CreatedBranch {
  readonly branch: { readonly id: string };
  readonly operations: readonly { readonly id: string }[];
}

/**
 * Neon's branches (ADR 0017): a branch of the project's default branch as it was at a past
 * moment inside the history window, with a compute to connect to, deleted once checked.
 */
export class NeonDatabaseBranches implements DatabaseBranches {
  private readonly fetch: typeof globalThis.fetch;
  private readonly pollIntervalMs: number;
  private readonly timeoutMs: number;

  constructor(private readonly options: NeonOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
    this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  }

  async restoredTo(point: Date): Promise<RestoredDatabase> {
    const timestamp = point.toISOString().replace(/\.\d{3}Z$/, 'Z');
    const created = await this.call<CreatedBranch>('POST', '/branches', {
      branch: {
        name: `restore-drill-${timestamp.replaceAll(':', '-')}`,
        parent_timestamp: timestamp,
      },
      endpoints: [{ type: 'read_write' }],
    });
    const branchId = created.branch.id;
    const discard = () => this.deleteBranch(branchId);
    try {
      for (const { id } of created.operations) await this.finished(id);
      const { databaseName, roleName } = this.options;
      const query = new URLSearchParams({
        branch_id: branchId,
        database_name: databaseName,
        role_name: roleName,
      });
      const { uri } = await this.call<{ uri: string }>(
        'GET',
        `/connection_uri?${query.toString()}`,
      );
      return { connectionString: uri, discard };
    } catch (error) {
      await discard();
      throw error;
    }
  }

  private async finished(operationId: string): Promise<void> {
    const attempts = Math.ceil(this.timeoutMs / this.pollIntervalMs);
    for (let attempt = 1; ; attempt += 1) {
      const { operation } = await this.call<{ operation: { status: string } }>(
        'GET',
        `/operations/${encodeURIComponent(operationId)}`,
      );
      if (operation.status === FINISHED) return;
      if (FAILED.has(operation.status)) {
        throw new Error(`Neon's operation ${operationId} ${operation.status}`);
      }
      if (attempt >= attempts) throw new Error(`Neon's operation ${operationId} timed out`);
      await delay(this.pollIntervalMs);
    }
  }

  private async deleteBranch(branchId: string): Promise<void> {
    await this.call('DELETE', `/branches/${encodeURIComponent(branchId)}`);
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const response = await this.fetch(
      `${NEON_API}/projects/${encodeURIComponent(this.options.projectId)}${path}`,
      {
        method,
        headers: {
          authorization: `Bearer ${this.options.apiKey}`,
          accept: 'application/json',
          ...(body !== undefined && { 'content-type': 'application/json' }),
        },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      },
    );
    // Neon's answer may echo what was asked, never user content, but the drill logs status only.
    if (!response.ok)
      throw new Error(
        `Neon answered ${method} ${path.split('?')[0]} with ${String(response.status)}`,
      );
    return (await response.json()) as T;
  }
}
