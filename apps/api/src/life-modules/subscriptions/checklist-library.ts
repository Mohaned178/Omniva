import { Injectable } from '@nestjs/common';
import { foldedText } from '@omniva/domain-rules';
import type {
  AddedFromChecklist,
  AddFromChecklistRequest,
  Checklist,
  RecordView,
} from '@omniva/schemas';
import type { WorkspaceAccess } from '../../identity/workspace-access.js';
import { ScopedDatabase } from '../../platform/database/scoped-database.js';
import { RecordChanges } from '../../records/record-changes.js';
import { RecordSummaries } from '../../records/record-summaries.js';
import { SUBSCRIPTION_CHECKLIST } from './subscription-checklist.js';
import { UnknownChecklistService } from './unknown-checklist-service.js';

const SUBSCRIPTION_TYPE_KEY = 'subscription';

/** A member adding many subscriptions at once from the checklist (spec H3 102). */
@Injectable()
export class ChecklistLibrary {
  constructor(
    private readonly database: ScopedDatabase,
    private readonly changes: RecordChanges,
    private readonly summaries: RecordSummaries,
  ) {}

  checklist(): Checklist {
    return {
      categories: SUBSCRIPTION_CHECKLIST.categories.map(({ key, services }) => ({
        key,
        services: [...services],
      })),
    };
  }

  /**
   * Makes a Subscription for each service ticked, with its name and no price yet. A service the
   * member already has, by name however it is written, is left alone and named, so adding the
   * same list again is safe (CODING_STANDARDS §8). All of it is saved together or not at all.
   */
  async addFrom(
    access: WorkspaceAccess,
    { services }: AddFromChecklistRequest,
  ): Promise<AddedFromChecklist> {
    const names = onTheChecklist(services);
    return this.database.$scopedTransaction(access, async (transaction) => {
      const had = new Set(
        (
          await this.summaries.titlesOfType(transaction, access.workspaceId, SUBSCRIPTION_TYPE_KEY)
        ).map(foldedText),
      );
      const added: RecordView[] = [];
      const alreadyThere: string[] = [];
      for (const name of names) {
        if (had.has(foldedText(name))) alreadyThere.push(name);
        else {
          added.push(
            await this.changes.createIn(transaction, access, {
              typeKey: SUBSCRIPTION_TYPE_KEY,
              title: name,
              fields: {},
            }),
          );
        }
      }
      return { added, alreadyThere };
    });
  }
}

/** The names asked for, each once, in the order given; refuses any the checklist does not offer. */
function onTheChecklist(services: AddFromChecklistRequest['services']): readonly string[] {
  const names: string[] = [];
  for (const { categoryKey, name } of services) {
    const offered = SUBSCRIPTION_CHECKLIST.categories.find(({ key }) => key === categoryKey);
    if (offered === undefined || !offered.services.includes(name)) {
      throw new UnknownChecklistService('That service is not on the checklist.');
    }
    if (!names.includes(name)) names.push(name);
  }
  return names;
}
