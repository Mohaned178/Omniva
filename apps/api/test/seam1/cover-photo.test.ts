import { randomUUID } from 'node:crypto';
import type { RecordView } from '@omniva/schemas';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PDF_BYTES, PNG_BYTES, scannedFile, uploadedFile } from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** A record's cover photo: one of its own image files shown as its header picture (spec story 148). */
describe('cover photo', () => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;

  beforeAll(async () => {
    omniva = await OmnivaHarness.start();
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  });
  afterAll(async () => {
    await omniva.stop();
  });

  async function createCar(user: Visitor = me, inWorkspace: string = workspaceId): Promise<string> {
    const { data } = await user.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: inWorkspace } },
      body: { typeKey: 'vehicle', title: 'Family car', fields: {} },
    });
    if (!data) throw new Error('The car was not created');
    return data.id;
  }

  /** An image attached to the record, scanned and available. */
  async function imageOf(recordId: string, user: Visitor = me, inWorkspace = workspaceId) {
    const uploaded = await uploadedFile(user, inWorkspace, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId,
    });
    return scannedFile(user, inWorkspace, uploaded.id);
  }

  async function setCover(recordId: string, coverFileId: string | null, user: Visitor = me) {
    return user.api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
      body: { coverFileId },
    });
  }

  async function recordOf(recordId: string): Promise<RecordView> {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId, recordId } },
    });
    if (!data) throw new Error('The record was not found');
    return data;
  }

  async function historyOf(recordId: string) {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/history', {
      params: { path: { workspaceId, recordId } },
    });
    return data?.entries ?? [];
  }

  async function attachedFileIds(recordId: string): Promise<string[]> {
    const { data } = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/files', {
      params: { path: { workspaceId, recordId } },
    });
    return (data?.files ?? []).map(({ id }) => id);
  }

  it('starts without a cover photo, and shows the one the user chose from the record’s own images', async () => {
    const carId = await createCar();
    const image = await imageOf(carId);
    const fresh = await recordOf(carId);

    const chosen = await setCover(carId, image.id);
    const reread = await recordOf(carId);

    expect(fresh.coverFileId).toBeNull();
    expect(chosen.response.status).toBe(200);
    expect(chosen.data?.coverFileId).toBe(image.id);
    expect(reread.coverFileId).toBe(image.id);
  });

  it('changes the cover photo to another image of the record, and takes it away again, keeping the file', async () => {
    const carId = await createCar();
    const first = await imageOf(carId);
    const second = await imageOf(carId);

    await setCover(carId, first.id);
    const changed = await setCover(carId, second.id);
    const removed = await setCover(carId, null);

    expect(changed.data?.coverFileId).toBe(second.id);
    expect(removed.response.status).toBe(200);
    expect(removed.data?.coverFileId).toBeNull();
    expect((await recordOf(carId)).coverFileId).toBeNull();
    // Removing it only restores the drawing: both files stay attached.
    expect((await attachedFileIds(carId)).sort()).toEqual([first.id, second.id].sort());
  });

  it('notes each change of the cover photo on the record’s history, and nothing when it stays as it was', async () => {
    const carId = await createCar();
    const first = await imageOf(carId);
    const second = await imageOf(carId);

    await setCover(carId, first.id);
    const unchanged = await setCover(carId, first.id);
    await setCover(carId, second.id);
    await setCover(carId, null);

    const entries = (await historyOf(carId)).filter(({ action }) => action === 'updated');
    expect(unchanged.response.status).toBe(200);
    expect(entries.map(({ changes }) => changes)).toEqual([
      [{ field: 'coverFile', before: null, after: first.id }],
      [{ field: 'coverFile', before: first.id, after: second.id }],
      [{ field: 'coverFile', before: second.id, after: null }],
    ]);
    expect(entries.every(({ actorUserId }) => actorUserId !== null)).toBe(true);
  });

  it('refuses a PDF, an image still being scanned, and a file attached to another record or to none', async () => {
    const carId = await createCar();
    const otherId = await createCar();
    const pdf = await uploadedFile(me, workspaceId, {
      mediaType: 'application/pdf',
      bytes: PDF_BYTES,
      recordId: carId,
    });
    await scannedFile(me, workspaceId, pdf.id);
    const onOther = await imageOf(otherId);
    const loose = await scannedFile(
      me,
      workspaceId,
      (await uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES })).id,
    );
    await omniva.stopWorker();
    const scanning = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: carId,
    });
    const refusals = await Promise.all(
      [pdf.id, scanning.id, onOther.id, loose.id, randomUUID()].map((fileId) =>
        setCover(carId, fileId),
      ),
    );
    await omniva.startWorker();

    expect(refusals.map(({ response }) => response.status)).toEqual([400, 400, 400, 400, 400]);
    expect(refusals.map(({ error }) => error?.code)).toEqual(Array(5).fill('COVER_FILE_REFUSED'));
    expect((await recordOf(carId)).coverFileId).toBeNull();
    expect((await recordOf(otherId)).coverFileId).toBeNull();
    expect((await historyOf(carId)).map(({ action }) => action)).not.toContain('updated');
  });

  it('clears the cover photo, on the history too, when its file is attached to another record', async () => {
    const carId = await createCar();
    const otherId = await createCar();
    const image = await imageOf(carId);
    await setCover(carId, image.id);

    const moved = await me.api.POST('/v1/workspaces/{workspaceId}/files/{fileId}/attach', {
      params: { path: { workspaceId, fileId: image.id } },
      body: { recordId: otherId },
    });

    expect(moved.response.status).toBe(200);
    expect((await recordOf(carId)).coverFileId).toBeNull();
    expect((await recordOf(otherId)).coverFileId).toBeNull();
    const lastEntry = (await historyOf(carId)).at(-1);
    expect(lastEntry?.action).toBe('updated');
    expect(lastEntry?.changes).toEqual([{ field: 'coverFile', before: image.id, after: null }]);
  });

  it('leaves another record’s cover photo alone when a file that is not its cover moves', async () => {
    const carId = await createCar();
    const otherId = await createCar();
    const cover = await imageOf(carId);
    const spare = await imageOf(carId);
    await setCover(carId, cover.id);

    await me.api.POST('/v1/workspaces/{workspaceId}/files/{fileId}/attach', {
      params: { path: { workspaceId, fileId: spare.id } },
      body: { recordId: otherId },
    });

    expect((await recordOf(carId)).coverFileId).toBe(cover.id);
  });

  it('keeps one workspace’s files and records out of another’s cover photos, both ways', async () => {
    const other = await signedInUser(omniva);
    const otherWorkspace = (await currentSessionOf(other)).personalWorkspace.id;
    const theirCar = await createCar(other, otherWorkspace);
    const theirImage = await imageOf(theirCar, other, otherWorkspace);
    const myCar = await createCar();
    const myImage = await imageOf(myCar);

    const theirFileOnMyCar = await setCover(myCar, theirImage.id);
    const myFileOnTheirCar = await other.api.PATCH(
      '/v1/workspaces/{workspaceId}/records/{recordId}',
      {
        params: { path: { workspaceId: otherWorkspace, recordId: theirCar } },
        body: { coverFileId: myImage.id },
      },
    );
    const throughMyWorkspace = await me.api.PATCH(
      '/v1/workspaces/{workspaceId}/records/{recordId}',
      {
        params: { path: { workspaceId, recordId: theirCar } },
        body: { coverFileId: myImage.id },
      },
    );
    const throughTheirWorkspace = await me.api.PATCH(
      '/v1/workspaces/{workspaceId}/records/{recordId}',
      {
        params: { path: { workspaceId: otherWorkspace, recordId: theirCar } },
        body: { coverFileId: null },
      },
    );

    expect(theirFileOnMyCar.response.status).toBe(400);
    expect(theirFileOnMyCar.error?.code).toBe('COVER_FILE_REFUSED');
    expect(myFileOnTheirCar.response.status).toBe(400);
    expect(myFileOnTheirCar.error?.code).toBe('COVER_FILE_REFUSED');
    expect(throughMyWorkspace.response.status).toBe(404);
    expect(throughTheirWorkspace.response.status).toBe(404);
    expect((await recordOf(myCar)).coverFileId).toBeNull();
    const theirs = await other.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
      params: { path: { workspaceId: otherWorkspace, recordId: theirCar } },
    });
    expect(theirs.data?.coverFileId).toBeNull();
  });
});
