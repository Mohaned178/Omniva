import { randomUUID } from 'node:crypto';
import type { MalwareScanner } from '../../src/platform/scanning/malware-scanner.js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { withDatabaseAdmin } from './support/database-admin.js';
import {
  PDF_BYTES,
  PNG_BYTES,
  TEXT_BYTES,
  eicarTestFile,
  scannedFile,
  uploadFile,
  uploadedFile,
} from './support/files.js';
import { OmnivaHarness } from './support/omniva-harness.js';
import { TEST_WEB_ORIGIN } from './support/test-environment.js';
import { sharedWorkspaceWith } from './support/shared-workspace.js';
import {
  newTestStorageDirectory,
  removeTestStorageDirectory,
} from './support/test-storage-directory.js';
import { currentSessionOf, signedInUser } from './support/users.js';
import type { Visitor } from './support/visitor.js';

/** The most a link may live: short enough that a leaked one soon stops working. */
const LONGEST_LINK_LIFE_SECONDS = 600;
const FREE_PLAN_LIMIT_BYTES = 25 * 1024 * 1024;

/** A scanner that cannot reach ClamAV. */
const brokenScanner: MalwareScanner = {
  scan: () => Promise.reject(new Error('ClamAV is not answering')),
};

/**
 * Files: upload, scan, attach, preview and download (spec H1, stories 85–87). They behave the
 * same wherever the bytes are kept: in S3-compatible object storage, or on the server's disk
 * as in the free public deployment (ADR 0023).
 */
describe.each([
  { place: 'in object storage', driver: 's3' },
  { place: 'on the server’s disk', driver: 'disk' },
])('files kept $place', ({ driver }) => {
  let omniva: OmnivaHarness;
  let me: Visitor;
  let workspaceId: string;
  let storageDirectory: string | undefined;

  beforeAll(async () => {
    storageDirectory = driver === 'disk' ? await newTestStorageDirectory() : undefined;
    omniva = await OmnivaHarness.start({
      environment:
        storageDirectory === undefined
          ? {}
          : { FILE_STORAGE_DRIVER: 'disk', FILE_STORAGE_DIRECTORY: storageDirectory },
    });
    me = await signedInUser(omniva);
    workspaceId = (await currentSessionOf(me)).personalWorkspace.id;
  });
  afterAll(async () => {
    await omniva.stop();
    if (storageDirectory !== undefined) await removeTestStorageDirectory(storageDirectory);
  });

  async function createCar(): Promise<string> {
    const { data } = await me.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: { typeKey: 'vehicle', title: 'Family car', fields: {} },
    });
    if (!data) throw new Error('The car was not created');
    return data.id;
  }

  async function downloadLink(fileId: string) {
    return me.api.GET('/v1/workspaces/{workspaceId}/files/{fileId}/download-link', {
      params: { path: { workspaceId, fileId } },
    });
  }

  async function previewLink(fileId: string) {
    return me.api.GET('/v1/workspaces/{workspaceId}/files/{fileId}/preview-link', {
      params: { path: { workspaceId, fileId } },
    });
  }

  it('keeps an uploaded file unavailable until the worker has scanned it clean', async () => {
    await omniva.stopWorker();
    const uploaded = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    const whileScanning = await downloadLink(uploaded.id);
    await omniva.startWorker();
    const scanned = await scannedFile(me, workspaceId, uploaded.id);
    const afterScan = await downloadLink(uploaded.id);

    expect(uploaded.status).toBe('scanning');
    expect(whileScanning.response.status).toBe(409);
    expect(whileScanning.error?.code).toBe('FILE_NOT_AVAILABLE');
    expect(scanned.status).toBe('available');
    expect(afterScan.response.status).toBe(200);
  });

  it('serves an available file through a short-lived link, to members of its workspace only', async () => {
    const uploaded = await uploadedFile(me, workspaceId, {
      name: 'Lease agreement.pdf',
      mediaType: 'application/pdf',
      bytes: PDF_BYTES,
    });
    await scannedFile(me, workspaceId, uploaded.id);
    const stranger = await signedInUser(omniva);

    const { data: link } = await downloadLink(uploaded.id);
    const fetched = await me.follow(link?.url ?? '');
    const withoutSession = await omniva.visitor().follow(link?.url ?? '');
    const byStranger = await stranger.follow(link?.url ?? '');

    expect(link?.expiresInSeconds).toBeGreaterThan(0);
    expect(link?.expiresInSeconds).toBeLessThanOrEqual(LONGEST_LINK_LIFE_SECONDS);
    expect(fetched.status).toBe(200);
    expect(Buffer.from(await fetched.arrayBuffer())).toEqual(PDF_BYTES);
    expect(fetched.headers.get('content-disposition')).toMatch(/^attachment;/);
    expect(fetched.headers.get('content-disposition')).toContain('Lease%20agreement.pdf');
    expect(fetched.headers.get('x-content-type-options')).toBe('nosniff');
    expect(fetched.headers.get('cache-control')).toContain('no-store');
    expect(withoutSession.status).toBe(401);
    expect(byStranger.status).toBe(404);
  });

  it('stops each link working once the time the API gave it has passed', async () => {
    const uploaded = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    await scannedFile(me, workspaceId, uploaded.id);
    const links = [(await downloadLink(uploaded.id)).data, (await previewLink(uploaded.id)).data];
    const lifeMs = Math.min(...links.map((link) => link?.expiresInSeconds ?? 0)) * 1000;

    omniva.clock.advanceBy(lifeMs - 1000);
    const justBefore = await Promise.all(links.map((link) => me.follow(link?.url ?? '')));
    omniva.clock.advanceBy(1000);
    const once = await Promise.all(links.map((link) => me.follow(link?.url ?? '')));

    expect(justBefore.map(({ status }) => status)).toEqual([200, 200]);
    expect(once.map(({ status }) => status)).toEqual([403, 403]);
  });

  it('refuses to serve the bytes with the link altered', async () => {
    const [uploaded, other] = await Promise.all(
      [1, 2].map(() => uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES })),
    );
    await scannedFile(me, workspaceId, uploaded?.id ?? '');
    await scannedFile(me, workspaceId, other?.id ?? '');
    const { data: link } = await downloadLink(uploaded?.id ?? '');
    const altered = (change: (url: URL) => void) => {
      const url = new URL(link?.url ?? '');
      change(url);
      return me.follow(url.toString());
    };

    const longer = await altered((url) => {
      url.searchParams.set('expires', String(Number(url.searchParams.get('expires')) + 3600));
    });
    const shownInstead = await altered((url) => {
      url.searchParams.set('disposition', 'inline');
    });
    const anotherFile = await altered((url) => {
      url.pathname = url.pathname.replace(uploaded?.id ?? '', other?.id ?? '');
    });

    expect([longer.status, shownInstead.status, anotherFile.status]).toEqual([403, 403, 403]);
  });

  it('rejects an infected file, tells the user and throws its bytes away', async () => {
    const uploaded = await uploadedFile(me, workspaceId, {
      name: 'invoice.pdf',
      mediaType: 'application/pdf',
      bytes: eicarTestFile(),
    });

    const scanned = await scannedFile(me, workspaceId, uploaded.id);
    const download = await downloadLink(uploaded.id);
    const preview = await previewLink(uploaded.id);
    const stored = await withDatabaseAdmin((admin) =>
      admin.query<{ object_key: string }>('SELECT object_key FROM stored_file WHERE id = $1', [
        uploaded.id,
      ]),
    );
    const readBack = omniva.fileStorage().read(stored.rows[0]?.object_key ?? '');

    expect(scanned.status).toBe('infected');
    expect(download.response.status).toBe(409);
    expect(preview.response.status).toBe(409);
    await expect(readBack).rejects.toThrow();
  });

  it('never makes a file available when the scan cannot finish', async () => {
    await omniva.stopWorker();
    const stoppedWorkerOptions = await OmnivaHarness.start({ workerScanner: brokenScanner });
    try {
      const user = await signedInUser(stoppedWorkerOptions);
      const ownWorkspace = (await currentSessionOf(user)).personalWorkspace.id;
      const uploaded = await uploadedFile(user, ownWorkspace, {
        mediaType: 'image/png',
        bytes: PNG_BYTES,
      });
      await new Promise((resolve) => setTimeout(resolve, 3_000));

      const { data: file } = await user.api.GET('/v1/workspaces/{workspaceId}/files/{fileId}', {
        params: { path: { workspaceId: ownWorkspace, fileId: uploaded.id } },
      });

      expect(file?.status).toBe('scanning');
    } finally {
      await stoppedWorkerOptions.stop();
      await omniva.startWorker();
    }
  });

  it('does not scan again, nor lose the file, when the scan job is delivered twice', async () => {
    const uploaded = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    await scannedFile(me, workspaceId, uploaded.id);

    await omniva.queueFileScanAgain({ workspaceId, fileId: uploaded.id });
    await new Promise((resolve) => setTimeout(resolve, 2_000));

    expect((await scannedFile(me, workspaceId, uploaded.id)).status).toBe('available');
    expect((await downloadLink(uploaded.id)).response.status).toBe(200);
  });

  it('refuses a file over the plan’s size limit', async () => {
    const response = await uploadFile(me, workspaceId, {
      mediaType: 'application/octet-stream',
      bytes: Buffer.alloc(FREE_PLAN_LIMIT_BYTES + 1),
    });

    expect(response.status).toBe(413);
    expect(((await response.json()) as { code: string }).code).toBe('FILE_TOO_LARGE');
  });

  it('refuses an upload that does not say how big the file is', async () => {
    const response = await uploadFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: new Blob([PNG_BYTES]).stream(),
    });

    expect(response.status).toBe(411);
    expect(((await response.json()) as { code: string }).code).toBe('FILE_SIZE_REQUIRED');
  });

  it('refuses an upload whose body is not sent as the file’s raw bytes', async () => {
    const before = await storedFileCount();

    const response = await me.raw('POST', '/v1/workspaces/{workspaceId}/files', {
      params: { workspaceId },
      query: { name: 'settings.json', mediaType: 'application/json' },
      bytes: Buffer.from('{"theme":"dark"}'),
      headers: { 'Content-Type': 'application/json' },
    });

    expect(response.status).toBe(415);
    expect(((await response.json()) as { code: string }).code).toBe('UPLOAD_NOT_RAW_BYTES');
    expect(await storedFileCount()).toBe(before);
  });

  it('stores nothing, and keeps serving, when the uploader goes away part-way', async () => {
    const before = await storedFileCount();
    const abandoned = new AbortController();
    const firstHalf = new Uint8Array(PNG_BYTES.subarray(0, PNG_BYTES.length / 2));
    const neverFinished = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(firstHalf);
      },
    });

    const upload = me.raw('POST', '/v1/workspaces/{workspaceId}/files', {
      params: { workspaceId },
      query: { name: 'half.png', mediaType: 'image/png' },
      bytes: neverFinished,
      headers: { 'Content-Length': String(PNG_BYTES.length) },
      signal: abandoned.signal,
    });
    await new Promise((resolve) => setTimeout(resolve, 500));
    abandoned.abort();
    await expect(upload).rejects.toThrow();
    await new Promise((resolve) => setTimeout(resolve, 1_000));

    const afterwards = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    expect(await storedFileCount()).toBe(before + 1);
    expect(afterwards.status).toBe('scanning');
  });

  it('names a saved copy after the file, however its name is punctuated', async () => {
    const uploaded = await uploadedFile(me, workspaceId, {
      name: "Bob's lease (final).pdf",
      mediaType: 'application/pdf',
      bytes: PDF_BYTES,
    });
    await scannedFile(me, workspaceId, uploaded.id);

    const { data: link } = await downloadLink(uploaded.id);
    const fetched = await me.follow(link?.url ?? '');

    expect(fetched.headers.get('content-disposition')).toBe(
      `attachment; filename="Bob's lease (final).pdf"; ` +
        `filename*=UTF-8''Bob%27s%20lease%20%28final%29.pdf`,
    );
  });

  it('previews an image or PDF it recognises in the bytes, and nothing else', async () => {
    const image = await uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES });
    const pdf = await uploadedFile(me, workspaceId, {
      mediaType: 'application/pdf',
      bytes: PDF_BYTES,
    });
    const notes = await uploadedFile(me, workspaceId, {
      mediaType: 'text/plain',
      bytes: TEXT_BYTES,
    });
    const pretender = await uploadedFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: TEXT_BYTES,
    });
    const markup = await uploadedFile(me, workspaceId, {
      mediaType: 'image/svg+xml',
      bytes: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
    });
    const scanned = await Promise.all(
      [image, pdf, notes, pretender, markup].map(({ id }) => scannedFile(me, workspaceId, id)),
    );

    const imageLink = (await previewLink(image.id)).data;
    const pdfLink = (await previewLink(pdf.id)).data;
    const refused = await Promise.all(
      [notes, pretender, markup].map(async ({ id }) => (await previewLink(id)).response.status),
    );
    const shownImage = await me.follow(imageLink?.url ?? '');
    const shownPdf = await me.follow(pdfLink?.url ?? '');

    expect(scanned.map(({ previewType }) => previewType)).toEqual([
      'image/png',
      'application/pdf',
      null,
      null,
      null,
    ]);
    expect(refused).toEqual([400, 400, 400]);
    expect(shownImage.headers.get('content-type')).toBe('image/png');
    expect(shownImage.headers.get('content-disposition')).toMatch(/^inline;/);
    expect(shownPdf.headers.get('content-type')).toBe('application/pdf');
    expect(Buffer.from(await shownPdf.arrayBuffer())).toEqual(PDF_BYTES);
    // Only the web app may show a preview in its page.
    expect(shownPdf.headers.get('content-security-policy')).toBe(
      `frame-ancestors ${TEST_WEB_ORIGIN}`,
    );
  });

  it('attaches a file to any record, when uploading or afterwards, and lists it with the record', async () => {
    const carId = await createCar();
    const atUpload = await uploadedFile(me, workspaceId, {
      name: 'Registration.pdf',
      mediaType: 'application/pdf',
      bytes: PDF_BYTES,
      recordId: carId,
    });
    const loose = await uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES });
    const attached = await me.api.POST('/v1/workspaces/{workspaceId}/files/{fileId}/attach', {
      params: { path: { workspaceId, fileId: loose.id } },
      body: { recordId: carId },
    });

    const listed = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/files', {
      params: { path: { workspaceId, recordId: carId } },
    });
    const history = await me.api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/history', {
      params: { path: { workspaceId, recordId: carId } },
    });

    expect(atUpload.recordId).toBe(carId);
    expect(loose.recordId).toBeNull();
    expect(attached.data?.recordId).toBe(carId);
    expect(listed.data?.files.map(({ id }) => id).sort()).toEqual([atUpload.id, loose.id].sort());
    expect(listed.data?.files.find(({ id }) => id === atUpload.id)).toMatchObject({
      name: 'Registration.pdf',
      mediaType: 'application/pdf',
      sizeBytes: PDF_BYTES.length,
    });
    expect(history.data?.entries.map(({ action }) => action)).toEqual([
      'created',
      'file_attached',
      'file_attached',
    ]);
  });

  it('stores nothing when the record to attach to does not exist', async () => {
    const before = await storedFileCount();

    const response = await uploadFile(me, workspaceId, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
      recordId: randomUUID(),
    });

    expect(response.status).toBe(404);
    expect(await storedFileCount()).toBe(before);
  });

  it('lets a viewer see and download files but not upload or attach them', async () => {
    const owner = await signedInUser(omniva);
    const viewer = await signedInUser(omniva);
    const shared = await sharedWorkspaceWith([
      { userId: (await currentSessionOf(owner)).user.id, role: 'owner' },
      { userId: (await currentSessionOf(viewer)).user.id, role: 'viewer' },
    ]);
    const uploaded = await uploadedFile(owner, shared, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    await scannedFile(owner, shared, uploaded.id);

    const seen = await viewer.api.GET('/v1/workspaces/{workspaceId}/files/{fileId}', {
      params: { path: { workspaceId: shared, fileId: uploaded.id } },
    });
    const downloaded = await viewer.api.GET(
      '/v1/workspaces/{workspaceId}/files/{fileId}/download-link',
      { params: { path: { workspaceId: shared, fileId: uploaded.id } } },
    );
    const uploadAttempt = await uploadFile(viewer, shared, {
      mediaType: 'image/png',
      bytes: PNG_BYTES,
    });
    const { data: record } = await owner.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: shared } },
      body: { typeKey: 'vehicle', title: 'Shared car', fields: {} },
    });
    const attachAttempt = await viewer.api.POST(
      '/v1/workspaces/{workspaceId}/files/{fileId}/attach',
      {
        params: { path: { workspaceId: shared, fileId: uploaded.id } },
        body: { recordId: record?.id ?? '' },
      },
    );

    expect(seen.response.status).toBe(200);
    expect(downloaded.response.status).toBe(200);
    expect(uploadAttempt.status).toBe(403);
    expect(attachAttempt.response.status).toBe(403);
  });

  it('refuses to attach a file to, or list the files of, a record in another workspace', async () => {
    const other = await signedInUser(omniva);
    const otherWorkspace = (await currentSessionOf(other)).personalWorkspace.id;
    const { data: theirRecord } = await other.api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId: otherWorkspace } },
      body: { typeKey: 'vehicle', title: 'Their car', fields: {} },
    });
    if (!theirRecord) throw new Error('Their record was not created');
    const mine = await uploadedFile(me, workspaceId, { mediaType: 'image/png', bytes: PNG_BYTES });

    const attached = await me.api.POST('/v1/workspaces/{workspaceId}/files/{fileId}/attach', {
      params: { path: { workspaceId, fileId: mine.id } },
      body: { recordId: theirRecord.id },
    });
    const listedThroughMine = await me.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/files',
      { params: { path: { workspaceId, recordId: theirRecord.id } } },
    );
    const theirFiles = await other.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/files',
      { params: { path: { workspaceId: otherWorkspace, recordId: theirRecord.id } } },
    );
    const theirHistory = await other.api.GET(
      '/v1/workspaces/{workspaceId}/records/{recordId}/history',
      { params: { path: { workspaceId: otherWorkspace, recordId: theirRecord.id } } },
    );

    expect(attached.response.status).toBe(404);
    expect(listedThroughMine.response.status).toBe(404);
    expect((await scannedFile(me, workspaceId, mine.id)).recordId).toBeNull();
    expect(theirFiles.data?.files).toEqual([]);
    expect(theirHistory.data?.entries.map(({ action }) => action)).toEqual(['created']);
  });

  async function storedFileCount(): Promise<number> {
    const { rows } = await withDatabaseAdmin((admin) =>
      admin.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM stored_file WHERE workspace_id = $1',
        [workspaceId],
      ),
    );
    return rows[0]?.count ?? 0;
  }
});
