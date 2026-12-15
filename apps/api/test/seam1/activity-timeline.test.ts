import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withDatabaseAdmin } from './support/database-admin.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { sharedWorkspaceWith } from './support/shared-workspace.js';
import { StandInTypesModule } from './support/stand-in-types.module.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

const HARNESS_START = new Date('2027-03-01T09:00:00.000Z');

interface Member {
  readonly visitor: Visitor;
  readonly workspaceId: string;
  readonly userId: string;
}

/** The Activity Timeline and a record's history: what changed, by whom, and undoing Omniva's changes (spec K132–K135). */
describe('Activity Timeline', () => {
  let omniva: OmnivaHarness;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start({ apiModules: [StandInTypesModule] });
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function newMember(): Promise<Member> {
    omniva.clock.setTo(HARNESS_START);
    const visitor = await signedInUser(omniva);
    const session = await currentSessionOf(visitor);
    return { visitor, workspaceId: session.personalWorkspace.id, userId: session.user.id };
  }

  async function subscribe({ visitor, workspaceId }: Member, title: string, renewsOn: string) {
    const { data } = await visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey: 'stand_in_subscription',
        title,
        fields: { renewsOn },
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true },
        reminderRules: [],
      },
    });
    if (!data) throw new Error('The subscription was not created');
    await omniva.recordChangesPassedOn();
    return data.id;
  }

  async function timelineOf({ visitor, workspaceId }: Member, limit?: number) {
    const { data, response } = await visitor.api.GET('/v1/workspaces/{workspaceId}/activity', {
      params: { path: { workspaceId }, query: limit === undefined ? {} : { limit } },
    });
    expect(response.status).toBe(200);
    return data?.entries ?? [];
  }

  async function historyOf({ visitor, workspaceId }: Member, recordId: string) {
    const { data } = await visitor.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId, recordId } } },
    );
    return data?.entries ?? [];
  }

  async function itIsNow(instant: string): Promise<void> {
    omniva.clock.setTo(new Date(instant));
    await omniva.passedDatesChecked();
    await omniva.recordChangesPassedOn();
  }

  it('lists the workspace’s changes newest first, each pointing at its record', async () => {
    const member = await newMember();
    const streaming = await subscribe(member, 'Streaming', '2027-06-15');
    omniva.clock.setTo(new Date('2027-03-01T10:00:00Z'));
    await member.visitor.api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/archive', {
      params: { path: { workspaceId: member.workspaceId, recordId: streaming } },
    });

    const entries = await timelineOf(member);

    expect(
      entries.map(({ action, recordId, actorUserId }) => ({ action, recordId, actorUserId })),
    ).toEqual([
      { action: 'archived', recordId: streaming, actorUserId: member.userId },
      { action: 'created', recordId: streaming, actorUserId: member.userId },
    ]);
  });

  it('shows a record’s current title rather than a copy taken when it changed', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-06-15');
    await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: member.workspaceId, recordId } },
      body: { title: 'Music' },
    });

    const entries = await timelineOf(member);

    expect(entries.map(({ recordTitle }) => recordTitle)).toEqual(['Music', 'Music']);
  });

  it('shows what a record’s fields were and became in its history', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-06-15');
    await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: member.workspaceId, recordId } },
      body: { title: 'Music', fields: { renewsOn: '2027-07-15' } },
    });

    const entries = await historyOf(member, recordId);

    expect(entries.at(-1)?.changes).toEqual([
      { field: 'title', before: 'Streaming', after: 'Music' },
      { field: 'fields.renewsOn', before: '2027-06-15', after: '2027-07-15' },
    ]);
    expect(entries[0]?.changes).toEqual([]);
  });

  it('shows a changed reminder and a changed cycle in a record’s history', async () => {
    const member = await newMember();
    const created = await member.visitor.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: member.workspaceId } },
      body: {
        typeKey: 'stand_in_subscription',
        title: 'Streaming',
        fields: { renewsOn: '2027-06-15' },
        reminderRules: [{ keyDateField: 'renewsOn', daysBefore: 30 }],
      },
    });
    const recordId = created.data?.id ?? '';
    await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: member.workspaceId, recordId } },
      body: {
        reminderRules: [{ keyDateField: 'renewsOn', daysBefore: 3 }],
        recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: false },
      },
    });
    await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: member.workspaceId, recordId } },
      body: { recurrence: { rule: 'FREQ=MONTHLY', isAutoRenewing: true } },
    });

    const entries = await historyOf(member, recordId);

    expect(entries.at(-2)?.changes).toEqual([
      { field: 'reminderRules.renewsOn', before: 30, after: 3 },
      { field: 'recurrence', before: null, after: 'FREQ=MONTHLY;INTERVAL=1' },
    ]);
    expect(entries.at(-1)?.changes).toEqual([
      { field: 'autoRenewing', before: 'no', after: 'yes' },
    ]);
  });

  it('shows what Omniva’s roll moved the renewal from and to', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-03-15');

    await itIsNow('2027-03-16T08:00:00Z');

    const roll = (await historyOf(member, recordId)).find(
      ({ action }) => action === 'rolled_forward',
    );
    expect(roll?.changes).toEqual([
      { field: 'fields.renewsOn', before: '2027-03-15', after: '2027-04-15' },
    ]);
  });

  it('shows automatic changes as made by Omniva and lets the user undo them from the timeline', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-03-15');
    await itIsNow('2027-03-16T08:00:00Z');

    const roll = (await timelineOf(member)).find(({ action }) => action === 'rolled_forward');
    expect(roll).toMatchObject({ recordId, actorUserId: null, isUndoable: true });
    omniva.clock.setTo(new Date('2027-03-16T09:00:00Z'));
    await member.visitor.api.POST(
      '/v1/workspaces/{workspaceId}/automatic-changes/{automaticChangeId}/undo',
      {
        params: {
          path: {
            workspaceId: member.workspaceId,
            automaticChangeId: roll?.automaticChangeId ?? '',
          },
        },
      },
    );

    const after = await timelineOf(member);
    expect(after[0]).toMatchObject({
      action: 'undone',
      actorUserId: member.userId,
      isUndoable: false,
    });
    expect(after.find(({ action }) => action === 'rolled_forward')?.isUndoable).toBe(false);
  });

  it('offers the undo of Omniva’s change only to members who may make changes', async () => {
    const [editorVisitor, viewerVisitor] = await Promise.all([
      signedInUser(omniva),
      signedInUser(omniva),
    ]);
    const [editorSession, viewerSession] = await Promise.all([
      currentSessionOf(editorVisitor),
      currentSessionOf(viewerVisitor),
    ]);
    const workspaceId = await sharedWorkspaceWith([
      { userId: editorSession.user.id, role: 'editor' },
      { userId: viewerSession.user.id, role: 'viewer' },
    ]);
    const editor = { visitor: editorVisitor, workspaceId, userId: editorSession.user.id };
    const viewer = { visitor: viewerVisitor, workspaceId, userId: viewerSession.user.id };
    omniva.clock.setTo(HARNESS_START);
    await subscribe(editor, 'Streaming', '2027-03-15');
    await itIsNow('2027-03-16T08:00:00Z');

    const rollAs = async (member: Member) =>
      (await timelineOf(member)).find(({ action }) => action === 'rolled_forward');

    expect(await rollAs(editor)).toMatchObject({ isUndoable: true });
    expect(await rollAs(viewer)).toMatchObject({ isUndoable: false });
  });

  it('shows what a record’s custom fields were and became in its history', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-06-15');
    const change = (customFields: readonly { label: string; value: string }[]) =>
      member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params: { path: { workspaceId: member.workspaceId, recordId } },
        body: { customFields: [...customFields] },
      });
    await change([{ label: 'Plan', value: 'Single' }]);
    await change([{ label: 'Plan', value: 'Family' }]);

    const entries = await historyOf(member, recordId);

    expect(entries.slice(-2).map(({ changes }) => changes)).toEqual([
      [{ field: 'customFields.Plan', before: null, after: 'Single' }],
      [{ field: 'customFields.Plan', before: 'Single', after: 'Family' }],
    ]);
  });

  it('keeps no record of what the user only looked at', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-06-15');
    const before = await timelineOf(member);

    const { visitor, workspaceId } = member;
    await visitor.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    await visitor.api.GET('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId }, query: { module: 'subscriptions' } },
    });
    await historyOf(member, recordId);
    await visitor.api.GET('/v1/workspaces/{workspaceId}/overview', {
      params: { path: { workspaceId } },
    });

    expect(await timelineOf(member)).toEqual(before);
  });

  it('shows no more than the limit asked for, the newest first', async () => {
    const member = await newMember();
    await subscribe(member, 'First', '2027-06-15');
    omniva.clock.setTo(new Date('2027-03-01T10:00:00Z'));
    await subscribe(member, 'Second', '2027-06-15');

    const entries = await timelineOf(member, 1);

    expect(entries.map(({ recordTitle }) => recordTitle)).toEqual(['Second']);
  });

  it('lets a record’s deletion take its before and after with it', async () => {
    const member = await newMember();
    const recordId = await subscribe(member, 'Streaming', '2027-06-15');
    await member.visitor.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: member.workspaceId, recordId } },
      body: { title: 'Secret title' },
    });

    const kept = await withDatabaseAdmin(async (admin) => {
      await admin.query('DELETE FROM record WHERE id = $1', [recordId]);
      const { rows } = await admin.query<{ changes: unknown }>(
        'SELECT changes FROM activity_entry WHERE workspace_id = $1',
        [member.workspaceId],
      );
      return JSON.stringify(rows);
    });

    expect(kept).not.toContain('Secret title');
    expect(kept).not.toContain('Streaming');
  });
});
