import { randomUUID } from 'node:crypto';
import type { CurrentSession } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { DatabaseClient } from '../../src/platform/database/database-client.js';
import type { ScopedDatabase } from '../../src/platform/database/scoped-database.js';
import { withDatabaseAdmin } from './support/database-admin.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** Gives the user a car whose registration reminder is scheduled. */
async function carWithAReminder(omniva: OmnivaHarness, user: Visitor): Promise<string> {
  const { personalWorkspace } = await currentSessionOf(user);
  const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId: personalWorkspace.id } },
    body: { typeKey: 'vehicle', title: 'Car', fields: { registrationExpiresOn: '2027-09-30' } },
  });
  if (!data) throw new Error('The car was not created');
  await omniva.recordChangesPassedOn();
  return data.id;
}

/** Gives the user an auto-renewing subscription whose renewal has passed, for Omniva to roll. */
async function subscriptionDueToRoll(omniva: OmnivaHarness, user: Visitor): Promise<string> {
  const { personalWorkspace } = await currentSessionOf(user);
  const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
    params: { path: { workspaceId: personalWorkspace.id } },
    body: {
      typeKey: 'stand_in_subscription',
      title: 'Streaming',
      fields: { renewsOn: '2027-02-15' },
      recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
      reminderRules: [],
    },
  });
  if (!data) throw new Error('The subscription was not created');
  return data.id;
}

/**
 * The second isolation layer on its own (ADR 0009, ADR 0018): the application's own database
 * connection is used directly, with no gate and no workspace filter in any query, and
 * PostgreSQL itself must refuse every row of another workspace.
 */
describe('PostgreSQL row-level security, with the application gate bypassed', () => {
  let omniva: OmnivaHarness;
  let scoped: ScopedDatabase;
  let unscoped: DatabaseClient;
  let myUserId: string;
  let theirUserId: string;
  let mine: CurrentSession['personalWorkspace'];
  let theirs: CurrentSession['personalWorkspace'];
  let myCarId: string;
  let theirCarId: string;
  let mySubscriptionId: string;
  let theirSubscriptionId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ apiModules: [StandInTypesModule] });
    scoped = omniva.scopedDatabase();
    unscoped = omniva.unscopedDatabase();
    const [me, them] = await Promise.all([signedInUser(omniva), signedInUser(omniva)]);
    ({
      user: { id: myUserId },
      personalWorkspace: mine,
    } = await currentSessionOf(me));
    ({
      user: { id: theirUserId },
      personalWorkspace: theirs,
    } = await currentSessionOf(them));
    [myCarId, theirCarId] = await Promise.all([
      carWithAReminder(omniva, me),
      carWithAReminder(omniva, them),
    ]);
    [mySubscriptionId, theirSubscriptionId] = await Promise.all([
      subscriptionDueToRoll(omniva, me),
      subscriptionDueToRoll(omniva, them),
    ]);
  });

  it('shows a transaction acting for a user only their own memberships and personal workspace, and no records', async () => {
    const visible = await scoped.$scopedTransaction({ userId: myUserId }, async (tx) => ({
      members: await tx.member.findMany({
        where: { workspaceId: { in: [mine.id, theirs.id] } },
        select: { workspaceId: true },
      }),
      workspaces: await tx.workspace.findMany({
        where: { id: { in: [mine.id, theirs.id] } },
        select: { id: true },
      }),
      records: await tx.record.count({
        where: { id: { in: [mine.mePersonId, theirs.mePersonId] } },
      }),
    }));

    expect(visible).toEqual({
      members: [{ workspaceId: mine.id }],
      workspaces: [{ id: mine.id }],
      records: 0,
    });
  });

  it('refuses a transaction that acts for a user inside a workspace they are not a member of', async () => {
    const attempt = scoped.$scopedTransaction({ workspaceId: theirs.id, userId: myUserId }, (tx) =>
      tx.record.count(),
    );

    await expect(attempt).rejects.toThrow(/not a member/);
  });
  afterAll(async () => {
    await omniva.stop();
  });

  it('shows a transaction scoped to one workspace only that workspace’s rows, even when asked for another’s by id', async () => {
    const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, async (tx) => ({
      records: await tx.record.findMany({
        where: { id: { in: [mine.mePersonId, theirs.mePersonId] } },
        select: { id: true },
      }),
      members: await tx.member.findMany({
        where: { workspaceId: { in: [mine.id, theirs.id] } },
        select: { workspaceId: true },
      }),
      workspaces: await tx.workspace.findMany({
        where: { id: { in: [mine.id, theirs.id] } },
        select: { id: true },
      }),
    }));

    expect(visible).toEqual({
      records: [{ id: mine.mePersonId }],
      members: [{ workspaceId: mine.id }],
      workspaces: [{ id: mine.id }],
    });
  });

  it('refuses to write a record into another workspace', async () => {
    const intrusion = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.record.create({
        data: {
          workspaceId: theirs.id,
          block: 'note',
          typeKey: 'note',
          homeModule: 'productivity',
          title: 'Planted',
        },
      }),
    );

    await expect(intrusion).rejects.toThrow(/row-level security/);
  });

  it('changes and deletes nothing in another workspace', async () => {
    const counts = await scoped.$scopedTransaction({ workspaceId: mine.id }, async (tx) => ({
      updated: (
        await tx.record.updateMany({ where: { id: theirs.mePersonId }, data: { title: 'X' } })
      ).count,
      deleted: (await tx.member.deleteMany({ where: { workspaceId: theirs.id } })).count,
    }));
    const theirMe = await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.record.findUnique({ where: { id: theirs.mePersonId }, select: { title: true } }),
    );

    expect(counts).toEqual({ updated: 0, deleted: 0 });
    expect(theirMe).toEqual({ title: 'Me' });
  });

  it('shows a transaction only its own workspace’s custom Types, and refuses to plant one in another’s', async () => {
    const own = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.customType.create({
        data: { workspaceId: mine.id, key: 'custom_mine', definition: {} },
        select: { workspaceId: true },
      }),
    );
    await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.customType.create({
        data: { workspaceId: theirs.id, key: 'custom_theirs', definition: {} },
        select: { id: true },
      }),
    );

    const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.customType.findMany({ select: { workspaceId: true } }),
    );
    const intrusion = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.customType.create({
        data: { workspaceId: theirs.id, key: 'custom_planted', definition: {} },
      }),
    );

    expect(own).toEqual({ workspaceId: mine.id });
    expect(visible).toEqual([{ workspaceId: mine.id }]);
    await expect(intrusion).rejects.toThrow(/row-level security/);
  });

  it('shows a transaction only its own workspace’s links, and refuses to link across workspaces', async () => {
    const [mineId, theirId] = [myCarId, theirCarId];
    const otherOfMine = mySubscriptionId;
    await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.link.create({
        data: {
          workspaceId: mine.id,
          fromRecordId: otherOfMine,
          toRecordId: mineId,
          relationship: 'related_to',
        },
      }),
    );
    await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.link.create({
        data: {
          workspaceId: theirs.id,
          fromRecordId: theirSubscriptionId,
          toRecordId: theirId,
          relationship: 'related_to',
        },
      }),
    );

    const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.link.findMany({ select: { workspaceId: true } }),
    );
    // Row-level security lets the row through only when it names the caller's workspace, and
    // the keys on both ends refuse it when a record is another workspace's.
    const acrossWorkspaces = (): Promise<unknown> =>
      scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.link.create({
          data: {
            workspaceId: mine.id,
            fromRecordId: otherOfMine,
            toRecordId: theirId,
            relationship: 'covers',
          },
        }),
      );
    const intoTheirWorkspace = (): Promise<unknown> =>
      scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.link.create({
          data: {
            workspaceId: theirs.id,
            fromRecordId: theirSubscriptionId,
            toRecordId: theirId,
            relationship: 'covers',
          },
        }),
      );

    expect(visible).toEqual([{ workspaceId: mine.id }]);
    await expect(acrossWorkspaces()).rejects.toThrow(/Foreign key constraint/);
    await expect(intoTheirWorkspace()).rejects.toThrow(/row-level security/);
  });

  it('shows a transaction only its own workspace’s stored files, and refuses to plant one in another’s', async () => {
    const stored = (workspaceId: string, objectKey: string) => ({
      workspaceId,
      uploadedBy: workspaceId === mine.id ? myUserId : theirUserId,
      name: 'papers.pdf',
      mediaType: 'application/pdf',
      sizeBytes: 1,
      status: 'scanning' as const,
      objectKey,
      uploadedAt: new Date(),
    });
    await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.storedFile.create({ data: stored(mine.id, `rls/${mine.id}`) }),
    );
    await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.storedFile.create({ data: stored(theirs.id, `rls/${theirs.id}`) }),
    );

    const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.storedFile.findMany({ select: { workspaceId: true } }),
    );
    const untouched = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.storedFile.updateMany({ where: { workspaceId: theirs.id }, data: { name: 'X' } }),
    );
    const intrusion = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.storedFile.create({ data: stored(theirs.id, `rls/planted-${theirs.id}`) }),
    );

    expect(visible).toEqual([{ workspaceId: mine.id }]);
    expect(untouched.count).toBe(0);
    await expect(intrusion).rejects.toThrow(/row-level security/);
  });

  it('refuses a cover photo that is another workspace’s file, and keeps a deleted file from taking the record’s workspace with it', async () => {
    const stored = (workspaceId: string, objectKey: string) => ({
      workspaceId,
      uploadedBy: workspaceId === mine.id ? myUserId : theirUserId,
      name: 'car.png',
      mediaType: 'image/png',
      sizeBytes: 1,
      status: 'available' as const,
      objectKey,
      uploadedAt: new Date(),
    });
    const [myFile, theirFile] = await Promise.all([
      scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.storedFile.create({ data: stored(mine.id, `cover/${mine.id}`), select: { id: true } }),
      ),
      scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
        tx.storedFile.create({
          data: stored(theirs.id, `cover/${theirs.id}`),
          select: { id: true },
        }),
      ),
    ]);

    const theirFileOnMyCar = (): Promise<unknown> =>
      scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.record.updateMany({ where: { id: myCarId }, data: { coverFileId: theirFile.id } }),
      );
    await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.record.updateMany({ where: { id: myCarId }, data: { coverFileId: myFile.id } }),
    );
    await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.storedFile.deleteMany({ where: { id: myFile.id } }),
    );
    const car = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.record.findUnique({
        where: { id: myCarId },
        select: { workspaceId: true, coverFileId: true },
      }),
    );

    await expect(theirFileOnMyCar()).rejects.toThrow(/Foreign key constraint/);
    // Deleting the file clears the cover photo alone: the record stays in its workspace.
    expect(car).toEqual({ workspaceId: mine.id, coverFileId: null });
  });

  it('shows a transaction only its own workspace’s import batches, and refuses to plant one in another’s', async () => {
    const batch = (workspaceId: string, idempotencyKey: string) => ({
      workspaceId,
      typeKey: 'vehicle',
      idempotencyKey,
      recordCount: 1,
      skippedCount: 0,
      importedAt: new Date(),
    });
    const made = async (workspaceId: string, recordId: string) =>
      scoped.$scopedTransaction({ workspaceId }, async (tx) => {
        const { id } = await tx.importBatch.create({
          data: batch(workspaceId, `rls-${workspaceId}`),
          select: { id: true },
        });
        await tx.importBatchRecord.create({
          data: { importBatchId: id, workspaceId, recordId },
        });
      });
    await made(mine.id, myCarId);
    await made(theirs.id, theirCarId);

    const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, async (tx) => ({
      batches: await tx.importBatch.findMany({ select: { workspaceId: true } }),
      records: await tx.importBatchRecord.findMany({ select: { workspaceId: true } }),
    }));
    const intrusion = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.importBatch.create({ data: batch(theirs.id, `rls-planted-${theirs.id}`) }),
    );

    expect(visible).toEqual({
      batches: [{ workspaceId: mine.id }],
      records: [{ workspaceId: mine.id }],
    });
    await expect(intrusion).rejects.toThrow(/row-level security/);
  });

  it('shows nothing to a query that names no workspace', async () => {
    const [records, members, workspaces, storedFiles] = await Promise.all([
      unscoped.record.count(),
      unscoped.member.count(),
      unscoped.workspace.count(),
      unscoped.storedFile.count(),
    ]);

    expect({ records, members, workspaces, storedFiles }).toEqual({
      records: 0,
      members: 0,
      workspaces: 0,
      storedFiles: 0,
    });
  });

  it('lets Omniva’s check for due reminders see the due notices of every workspace, and nothing else (ADR 0021)', async () => {
    const records = [myCarId, theirCarId];
    const visible = await scoped.$scopedTransaction({ task: 'reminders.find-due' }, async (tx) => ({
      notices: (
        await tx.reminderNotice.findMany({
          where: { recordId: { in: records } },
          distinct: ['workspaceId'],
          select: { workspaceId: true },
          orderBy: { workspaceId: 'asc' },
        })
      ).map(({ workspaceId }) => workspaceId),
      records: await tx.record.count({ where: { id: { in: records } } }),
      keyDates: await tx.keyDate.count({ where: { recordId: { in: records } } }),
      deliveries: await tx.reminderDelivery.count(),
      handlings: await tx.reminderHandling.count(),
      members: await tx.member.count(),
      workspaces: await tx.workspace.count(),
      activity: await tx.activityEntry.count(),
    }));

    expect(visible).toEqual({
      notices: [mine.id, theirs.id].sort(),
      records: 0,
      keyDates: 0,
      deliveries: 0,
      handlings: 0,
      members: 0,
      workspaces: 0,
      activity: 0,
    });
  });

  it('lets Omniva’s check for due reminders change nothing', async () => {
    const changed = await scoped.$scopedTransaction({ task: 'reminders.find-due' }, async (tx) => ({
      updated: (
        await tx.reminderNotice.updateMany({
          where: { recordId: myCarId },
          data: { daysBefore: 1 },
        })
      ).count,
      deleted: (await tx.reminderNotice.deleteMany({ where: { recordId: theirCarId } })).count,
    }));
    const planting = scoped.$scopedTransaction({ task: 'reminders.find-due' }, (tx) =>
      tx.reminderNotice.create({
        data: {
          workspaceId: theirs.id,
          recordId: theirCarId,
          fieldKey: 'registrationExpiresOn',
          occursOn: new Date('2030-01-01'),
          daysBefore: 1,
          remindOn: new Date('2029-12-31'),
          lapsesOn: new Date('2030-01-01'),
        },
      }),
    );

    expect(changed).toEqual({ updated: 0, deleted: 0 });
    await expect(planting).rejects.toThrow(/row-level security/);
  });

  it('lets Omniva’s daily reconciliation see which workspaces exist, by id, and nothing else (ADR 0021)', async () => {
    const records = [myCarId, theirCarId];
    const visible = await scoped.$scopedTransaction(
      { task: 'reminders.reconcile' },
      async (tx) => ({
        workspaces: (
          await tx.workspace.findMany({
            where: { id: { in: [mine.id, theirs.id] } },
            select: { id: true },
            orderBy: { id: 'asc' },
          })
        ).map(({ id }) => id),
        records: await tx.record.count({ where: { id: { in: records } } }),
        keyDates: await tx.keyDate.count({ where: { recordId: { in: records } } }),
        notices: await tx.reminderNotice.count({ where: { recordId: { in: records } } }),
        deliveries: await tx.reminderDelivery.count(),
        handlings: await tx.reminderHandling.count(),
        members: await tx.member.count(),
        activity: await tx.activityEntry.count(),
      }),
    );

    expect(visible).toEqual({
      workspaces: [mine.id, theirs.id].sort(),
      records: 0,
      keyDates: 0,
      notices: 0,
      deliveries: 0,
      handlings: 0,
      members: 0,
      activity: 0,
    });
  });

  it('lets Omniva’s daily reconciliation change nothing', async () => {
    const changed = await scoped.$scopedTransaction(
      { task: 'reminders.reconcile' },
      async (tx) => ({
        updated: (
          await tx.workspace.updateMany({
            where: { id: theirs.id },
            data: { timeZone: 'Asia/Tokyo' },
          })
        ).count,
        deleted: (await tx.workspace.deleteMany({ where: { id: theirs.id } })).count,
      }),
    );
    const theirSettings = await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.workspace.findUnique({ where: { id: theirs.id }, select: { timeZone: true } }),
    );

    expect(changed).toEqual({ updated: 0, deleted: 0 });
    expect(theirSettings).toEqual({ timeZone: null });
  });

  describe('the digest', () => {
    const DUE_ON = new Date('2027-03-08');
    let theirDigestId: string;

    async function digestOf(workspaceId: string): Promise<string> {
      const digest = await scoped.$scopedTransaction({ workspaceId }, (tx) =>
        tx.digest.create({
          data: {
            workspaceId,
            dueOn: DUE_ON,
            cadence: 'weekly',
            entries: {},
            createdAt: new Date('2027-03-08T08:00:00Z'),
          },
          select: { id: true },
        }),
      );
      return digest.id;
    }

    beforeAll(async () => {
      await digestOf(mine.id);
      theirDigestId = await digestOf(theirs.id);
    });

    it('shows a transaction scoped to one workspace only its own digests, even when asked for another’s by id', async () => {
      const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.digest.findMany({
          where: { workspaceId: { in: [mine.id, theirs.id] } },
          select: { workspaceId: true },
        }),
      );

      expect(visible).toEqual([{ workspaceId: mine.id }]);
    });

    it('refuses a digest planted in another workspace', async () => {
      const planting = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.digest.create({
          data: {
            workspaceId: theirs.id,
            dueOn: new Date('2027-03-15'),
            cadence: 'weekly',
            entries: {},
            createdAt: new Date('2027-03-15T08:00:00Z'),
          },
        }),
      );

      await expect(planting).rejects.toThrow(/row-level security/);
    });

    it('lets Omniva’s check for due digests see how every workspace wants its digest, and nothing else (ADR 0021)', async () => {
      const visible = await scoped.$scopedTransaction({ task: 'digests.find-due' }, async (tx) => ({
        workspaces: (
          await tx.workspace.findMany({
            where: { id: { in: [mine.id, theirs.id] } },
            select: { id: true },
            orderBy: { id: 'asc' },
          })
        ).map(({ id }) => id),
        digests: await tx.digest.count(),
        records: await tx.record.count({ where: { id: { in: [myCarId, theirCarId] } } }),
        members: await tx.member.count(),
      }));

      expect(visible).toEqual({
        workspaces: [mine.id, theirs.id].sort(),
        digests: 0,
        records: 0,
        members: 0,
      });
    });

    it('lets Omniva’s check for due digests change nothing', async () => {
      const changed = await scoped.$scopedTransaction({ task: 'digests.find-due' }, async (tx) => ({
        updated: (
          await tx.workspace.updateMany({
            where: { id: theirs.id },
            data: { digestCadence: 'monthly' },
          })
        ).count,
        deleted: (await tx.workspace.deleteMany({ where: { id: theirs.id } })).count,
      }));
      const theirDigest = await scoped.$scopedTransaction(
        { workspaceId: theirs.id },
        async (tx) => ({
          cadence: (
            await tx.workspace.findUniqueOrThrow({
              where: { id: theirs.id },
              select: { digestCadence: true },
            })
          ).digestCadence,
          digest: await tx.digest.count({ where: { id: theirDigestId } }),
        }),
      );

      expect(changed).toEqual({ updated: 0, deleted: 0 });
      expect(theirDigest).toEqual({ cadence: 'weekly', digest: 1 });
    });
  });

  describe('the calendar feed and the full exports', () => {
    const MADE_AT = new Date('2027-03-01T09:00:00Z');
    let myToken: string;
    let theirToken: string;
    let theirExportId: string;

    async function feedOf(workspaceId: string): Promise<string> {
      const token = randomUUID().replaceAll('-', '');
      await scoped.$scopedTransaction({ workspaceId }, (tx) =>
        tx.calendarFeed.create({ data: { workspaceId, token, createdAt: MADE_AT } }),
      );
      return token;
    }

    async function exportOf(workspaceId: string, userId: string): Promise<string> {
      const made = await scoped.$scopedTransaction({ workspaceId }, (tx) =>
        tx.fullExport.create({
          data: {
            workspaceId,
            requestedBy: userId,
            status: 'ready',
            requestedAt: MADE_AT,
            expiresAt: MADE_AT,
            objectKey: `workspaces/${workspaceId}/${randomUUID()}`,
          },
          select: { id: true },
        }),
      );
      return made.id;
    }

    beforeAll(async () => {
      myToken = await feedOf(mine.id);
      theirToken = await feedOf(theirs.id);
      await exportOf(mine.id, myUserId);
      theirExportId = await exportOf(theirs.id, theirUserId);
    });

    it('shows a transaction scoped to one workspace only its own feed and exports', async () => {
      const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, async (tx) => ({
        feeds: (await tx.calendarFeed.findMany({ select: { token: true } })).map((f) => f.token),
        exports: (await tx.fullExport.findMany({ select: { workspaceId: true } })).map(
          (e) => e.workspaceId,
        ),
      }));

      expect(visible).toEqual({ feeds: [myToken], exports: [mine.id] });
    });

    it('refuses a feed or an export planted in another workspace', async () => {
      const feed = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.calendarFeed.create({
          data: { workspaceId: theirs.id, token: randomUUID(), createdAt: MADE_AT },
        }),
      );
      const exported = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
        tx.fullExport.create({
          data: {
            workspaceId: theirs.id,
            requestedBy: myUserId,
            status: 'preparing',
            requestedAt: MADE_AT,
            objectKey: randomUUID(),
          },
        }),
      );

      await expect(feed).rejects.toThrow(/row-level security/);
      await expect(exported).rejects.toThrow(/row-level security/);
    });

    it('lets the feed lookup find a feed by its secret and see nothing else (ADR 0021)', async () => {
      const visible = await scoped.$scopedTransaction(
        { task: 'calendar-feed.find' },
        async (tx) => ({
          found: (
            await tx.calendarFeed.findUnique({
              where: { token: theirToken },
              select: { workspaceId: true },
            })
          )?.workspaceId,
          records: await tx.record.count(),
          exports: await tx.fullExport.count(),
          members: await tx.member.count(),
        }),
      );

      expect(visible).toEqual({ found: theirs.id, records: 0, exports: 0, members: 0 });
    });

    it('lets the feed lookup change nothing', async () => {
      const changed = await scoped.$scopedTransaction(
        { task: 'calendar-feed.find' },
        async (tx) => ({
          updated: (
            await tx.calendarFeed.updateMany({
              where: { token: theirToken },
              data: { showsFullTitles: true },
            })
          ).count,
          deleted: (await tx.calendarFeed.deleteMany({ where: { token: theirToken } })).count,
        }),
      );
      const planting = scoped.$scopedTransaction({ task: 'calendar-feed.find' }, (tx) =>
        tx.calendarFeed.create({
          data: { workspaceId: theirs.id, token: randomUUID(), createdAt: MADE_AT },
        }),
      );

      expect(changed).toEqual({ updated: 0, deleted: 0 });
      await expect(planting).rejects.toThrow(/row-level security/);
      const still = await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
        tx.calendarFeed.findUnique({
          where: { token: theirToken },
          select: { showsFullTitles: true },
        }),
      );
      expect(still).toEqual({ showsFullTitles: false });
    });

    it('lets the export sweep see every workspace’s exports and nothing else, and change nothing', async () => {
      const result = await scoped.$scopedTransaction(
        { task: 'full-exports.find-expired' },
        async (tx) => ({
          exports: await tx.fullExport.count({
            where: { workspaceId: { in: [mine.id, theirs.id] } },
          }),
          feeds: await tx.calendarFeed.count(),
          records: await tx.record.count(),
          updated: (
            await tx.fullExport.updateMany({
              where: { id: theirExportId },
              data: { removedAt: MADE_AT },
            })
          ).count,
          deleted: (await tx.fullExport.deleteMany({ where: { id: theirExportId } })).count,
        }),
      );

      expect(result).toEqual({ exports: 2, feeds: 0, records: 0, updated: 0, deleted: 0 });
    });
  });

  it('lets Omniva’s check for passed dates see the Key dates of every workspace, and nothing else (ADR 0021)', async () => {
    const records = [mySubscriptionId, theirSubscriptionId];
    const visible = await scoped.$scopedTransaction(
      { task: 'automation.find-passed' },
      async (tx) => ({
        keyDates: (
          await tx.keyDate.findMany({
            where: { recordId: { in: records } },
            distinct: ['workspaceId'],
            select: { workspaceId: true },
            orderBy: { workspaceId: 'asc' },
          })
        ).map(({ workspaceId }) => workspaceId),
        records: await tx.record.count({ where: { id: { in: records } } }),
        automaticChanges: await tx.automaticChange.count(),
        notices: await tx.reminderNotice.count({ where: { recordId: { in: records } } }),
        members: await tx.member.count(),
        workspaces: await tx.workspace.count(),
        activity: await tx.activityEntry.count(),
      }),
    );

    expect(visible).toEqual({
      keyDates: [mine.id, theirs.id].sort(),
      records: 0,
      automaticChanges: 0,
      notices: 0,
      members: 0,
      workspaces: 0,
      activity: 0,
    });
  });

  it('lets Omniva’s check for passed dates change nothing', async () => {
    const changed = await scoped.$scopedTransaction(
      { task: 'automation.find-passed' },
      async (tx) => ({
        updated: (
          await tx.keyDate.updateMany({
            where: { recordId: theirSubscriptionId },
            data: { passing: null },
          })
        ).count,
        deleted: (await tx.keyDate.deleteMany({ where: { recordId: theirSubscriptionId } })).count,
      }),
    );
    const theirKeyDates = await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.keyDate.findMany({ where: { recordId: theirSubscriptionId }, select: { passing: true } }),
    );

    expect(changed).toEqual({ updated: 0, deleted: 0 });
    expect(theirKeyDates).toEqual([{ passing: 'auto_roll' }]);
  });

  it('shows a transaction scoped to one workspace only that workspace’s automatic changes, and lets it plant none in another', async () => {
    omniva.clock.setTo(new Date('2027-03-02T09:00:00Z'));
    await omniva.passedDatesChecked();
    const records = [mySubscriptionId, theirSubscriptionId];

    const visible = await scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.automaticChange.findMany({
        where: { recordId: { in: records } },
        select: { recordId: true },
      }),
    );
    const unscopedCount = await unscoped.automaticChange.count();
    // Nothing is awaited between making a planting and expecting it to fail, or its rejection goes unhandled.
    const planting = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
      tx.automaticChange.create({
        data: {
          workspaceId: theirs.id,
          recordId: theirSubscriptionId,
          fieldKey: 'renewsOn',
          occursOn: new Date('2030-01-01'),
          kind: 'expiry',
          replacedState: 'active',
          madeAt: new Date(),
        },
      }),
    );

    expect(visible).toEqual([{ recordId: mySubscriptionId }]);
    await expect(planting).rejects.toThrow(/row-level security/);
    expect(unscopedCount).toBe(0);
  });

  it('shows a user’s email delivery problems to no one but that user, and lets no one plant one', async () => {
    const theirProblem = {
      userId: theirUserId,
      address: 'their-address@example.test',
      kind: 'bounced' as const,
      firstFailedAt: new Date(),
    };
    await scoped.$scopedTransaction({ userId: theirUserId }, (tx) =>
      tx.deliveryProblem.create({ data: theirProblem }),
    );

    const seenByMe = await scoped.$scopedTransaction({ userId: myUserId }, (tx) =>
      tx.deliveryProblem.count({ where: { userId: theirUserId } }),
    );
    const seenInTheirWorkspace = await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
      tx.deliveryProblem.count({ where: { userId: theirUserId } }),
    );
    const seenUnscoped = await unscoped.deliveryProblem.count({ where: { userId: theirUserId } });
    const planting = scoped.$scopedTransaction({ userId: myUserId }, (tx) =>
      tx.deliveryProblem.create({ data: { ...theirProblem, address: 'planted@example.test' } }),
    );

    expect({ seenByMe, seenInTheirWorkspace, seenUnscoped }).toEqual({
      seenByMe: 0,
      seenInTheirWorkspace: 0,
      seenUnscoped: 0,
    });
    await expect(planting).rejects.toThrow(/row-level security/);
  });

  describe('forwarding addresses and senders', () => {
    const NOW = new Date('2027-03-01T09:00:00.000Z');
    // Tokens are unique across the whole database, which earlier runs have also filled.
    const mineToken = randomUUID().replaceAll('-', '');
    const theirsToken = randomUUID().replaceAll('-', '');

    beforeAll(async () => {
      for (const [userId, token] of [
        [myUserId, mineToken],
        [theirUserId, theirsToken],
      ] as const) {
        await scoped.$scopedTransaction({ userId }, async (tx) => {
          await tx.forwardingAddress.upsert({
            where: { userId },
            create: { userId, token, createdAt: NOW },
            update: { token },
          });
          await tx.forwardingSender.createMany({
            data: [
              { userId, address: `verified-${token}@work.test`, verifiedAt: NOW, requestedAt: NOW },
              {
                userId,
                address: `pending-${token}@work.test`,
                verificationHash: token,
                requestedAt: NOW,
              },
            ],
            skipDuplicates: true,
          });
        });
      }
    });

    it('shows a user’s forwarding address and senders to no one but that user, and lets no one plant one', async () => {
      const seenByMe = await scoped.$scopedTransaction({ userId: myUserId }, async (tx) => ({
        addresses: (await tx.forwardingAddress.findMany({ select: { token: true } })).map(
          ({ token }) => token,
        ),
        senders: await tx.forwardingSender.count({ where: { userId: theirUserId } }),
      }));
      const seenInAWorkspace = await scoped.$scopedTransaction({ workspaceId: theirs.id }, (tx) =>
        tx.forwardingAddress.count(),
      );
      const seenUnscoped = await unscoped.forwardingAddress.count();
      const planting = scoped.$scopedTransaction({ userId: myUserId }, (tx) =>
        tx.forwardingSender.create({
          data: { userId: theirUserId, address: 'planted@work.test', requestedAt: NOW },
        }),
      );

      expect(seenByMe).toEqual({ addresses: [mineToken], senders: 0 });
      expect({ seenInAWorkspace, seenUnscoped }).toEqual({ seenInAWorkspace: 0, seenUnscoped: 0 });
      await expect(planting).rejects.toThrow(/row-level security/);
    });

    it('lets Omniva’s email intake find a user by their forwarding address and see who has verified which sender, and nothing else (ADR 0021)', async () => {
      const visible = await scoped.$scopedTransaction(
        { task: 'email-intake.find' },
        async (tx) => ({
          addresses: (
            await tx.forwardingAddress.findMany({
              where: { token: { in: [mineToken, theirsToken] } },
              select: { token: true },
              orderBy: { token: 'asc' },
            })
          ).map(({ token }) => token),
          senders: (
            await tx.forwardingSender.findMany({
              where: { userId: { in: [myUserId, theirUserId] } },
              select: { address: true },
              orderBy: { address: 'asc' },
            })
          ).map(({ address }) => address),
          captures: await tx.capture.count(),
          members: await tx.member.count(),
          workspaces: await tx.workspace.count(),
          files: await tx.storedFile.count(),
        }),
      );

      expect(visible).toEqual({
        // The tokens are random, so which sorts first is too.
        addresses: [mineToken, theirsToken].sort(),
        senders: [`verified-${mineToken}@work.test`, `verified-${theirsToken}@work.test`].sort(),
        captures: 0,
        members: 0,
        workspaces: 0,
        files: 0,
      });
    });

    it('lets Omniva’s email intake change nothing', async () => {
      const changed = await scoped.$scopedTransaction(
        { task: 'email-intake.find' },
        async (tx) => ({
          updated: (await tx.forwardingAddress.updateMany({ data: { token: 'c'.repeat(32) } }))
            .count,
          deleted: (await tx.forwardingSender.deleteMany({})).count,
        }),
      );
      const planting = scoped.$scopedTransaction({ task: 'email-intake.find' }, (tx) =>
        tx.forwardingSender.create({
          data: { userId: theirUserId, address: 'planted-by-intake@work.test', requestedAt: NOW },
        }),
      );

      expect(changed).toEqual({ updated: 0, deleted: 0 });
      await expect(planting).rejects.toThrow(/row-level security/);
    });
  });

  describe('Security logs and Second-factor resets', () => {
    const NOW = new Date('2027-03-01T09:00:00.000Z');
    // Link hashes are unique across the whole database, which earlier runs have also filled.
    const theirLinkHash = randomUUID().replaceAll('-', '');

    beforeAll(async () => {
      await scoped.$scopedTransaction({ userId: theirUserId }, async (tx) => {
        await tx.securityLogEntry.create({
          data: {
            userId: theirUserId,
            kind: 'signed-in',
            device: 'Firefox on Windows',
            occurredAt: NOW,
          },
        });
        await tx.secondFactorReset.deleteMany({ where: { userId: theirUserId } });
        await tx.secondFactorReset.create({
          data: { userId: theirUserId, confirmationHash: theirLinkHash, requestedAt: NOW },
        });
      });
    });

    it('shows a user’s Security log and Second-factor reset to no one but that user, and lets no one plant either', async () => {
      const seenByMe = await scoped.$scopedTransaction({ userId: myUserId }, async (tx) => ({
        entries: await tx.securityLogEntry.count({ where: { userId: theirUserId } }),
        resets: await tx.secondFactorReset.count({ where: { userId: theirUserId } }),
      }));
      const seenInTheirWorkspace = await scoped.$scopedTransaction(
        { workspaceId: theirs.id },
        async (tx) => ({
          entries: await tx.securityLogEntry.count(),
          resets: await tx.secondFactorReset.count(),
        }),
      );
      const seenUnscoped = {
        entries: await unscoped.securityLogEntry.count(),
        resets: await unscoped.secondFactorReset.count(),
      };
      const plantingAnEntry = scoped.$scopedTransaction({ userId: myUserId }, (tx) =>
        tx.securityLogEntry.create({
          data: { userId: theirUserId, kind: 'password-changed', occurredAt: NOW },
        }),
      );
      const plantingAReset = scoped.$scopedTransaction({ userId: myUserId }, (tx) =>
        tx.secondFactorReset.create({
          data: { userId: theirUserId, confirmationHash: randomUUID(), requestedAt: NOW },
        }),
      );

      const nothing = { entries: 0, resets: 0 };
      expect({ seenByMe, seenInTheirWorkspace, seenUnscoped }).toEqual({
        seenByMe: nothing,
        seenInTheirWorkspace: nothing,
        seenUnscoped: nothing,
      });
      // Both at once: awaiting one first would leave the other's rejection unhandled.
      await Promise.all([
        expect(plantingAnEntry).rejects.toThrow(/row-level security/),
        expect(plantingAReset).rejects.toThrow(/row-level security/),
      ]);
    });

    it('lets Omniva find a Second-factor reset by its link, and see and change nothing else (ADR 0021)', async () => {
      const found = await scoped.$scopedTransaction(
        { task: 'second-factor-reset.find' },
        async (tx) => ({
          reset: await tx.secondFactorReset.count({ where: { confirmationHash: theirLinkHash } }),
          entries: await tx.securityLogEntry.count(),
          members: await tx.member.count(),
          cancelled: (await tx.secondFactorReset.updateMany({ data: { cancelledAt: NOW } })).count,
          deleted: (await tx.secondFactorReset.deleteMany({})).count,
        }),
      );

      expect(found).toEqual({ reset: 1, entries: 0, members: 0, cancelled: 0, deleted: 0 });
    });
  });

  it('refuses to run a scoped transaction on a connection that could bypass row-level security', async () => {
    const applicationRole = await scoped.$scopedTransaction({}, async (tx) => {
      const [row] = await tx.$queryRaw<{ role: string }[]>`SELECT current_user AS role`;
      return row?.role ?? '';
    });

    await withDatabaseAdmin(async (admin) => {
      await admin.query(`ALTER ROLE ${admin.escapeIdentifier(applicationRole)} BYPASSRLS`);
      try {
        const attempt = scoped.$scopedTransaction({ workspaceId: mine.id }, (tx) =>
          tx.record.count(),
        );
        await expect(attempt).rejects.toThrow(/row-level security/);
      } finally {
        await admin.query(`ALTER ROLE ${admin.escapeIdentifier(applicationRole)} NOBYPASSRLS`);
      }
    });
  });

  it('protects every workspace-owned table with forced row-level security and a policy', async () => {
    const tables = await withDatabaseAdmin(async (admin) => {
      const { rows } = await admin.query<{
        table: string;
        isEnabled: boolean;
        isForced: boolean;
        policies: number;
      }>(`
        SELECT c.relname AS "table",
               c.relrowsecurity AS "isEnabled",
               c.relforcerowsecurity AS "isForced",
               (SELECT count(*)::int FROM pg_policy p WHERE p.polrelid = c.oid) AS "policies"
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relkind = 'r'
          AND (c.relname = 'workspace' OR EXISTS (
            SELECT 1 FROM pg_attribute a
            WHERE a.attrelid = c.oid AND a.attname = 'workspace_id' AND NOT a.attisdropped))
        ORDER BY c.relname`);
      return rows;
    });

    expect(tables.map(({ table }) => table)).toEqual(
      expect.arrayContaining([
        'activity_entry',
        'key_date',
        'member',
        'record',
        'reminder_delivery',
        'reminder_handling',
        'reminder_notice',
        'workspace',
      ]),
    );
    expect(
      tables.filter(
        ({ isEnabled, isForced, policies }) => !isEnabled || !isForced || policies === 0,
      ),
    ).toEqual([]);
  });
});
