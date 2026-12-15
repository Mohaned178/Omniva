import { randomUUID } from 'node:crypto';
import { mkdir, readdir, readFile, stat, symlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { setTimeout as sleep } from 'node:timers/promises';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DiskFileStorage } from '../../src/platform/storage/disk-file-storage.js';
import type { FileStorage } from '../../src/platform/storage/file-storage.js';
import { S3FileStorage } from '../../src/platform/storage/s3-file-storage.js';
import { TEST_FILE_BUCKET, testConfig } from './support/test-environment.js';
import {
  newTestStorageDirectory,
  removeTestStorageDirectory,
} from './support/test-storage-directory.js';

/** A place to keep files, and what to do when the test is over. */
interface StorageUnderTest {
  readonly storage: FileStorage;
  readonly dispose: () => Promise<void>;
}

async function s3(): Promise<StorageUnderTest> {
  const { fileStorage } = testConfig();
  if (fileStorage.kind !== 's3') throw new Error('The test environment keeps files in S3');
  const storage = new S3FileStorage({ ...fileStorage, bucket: TEST_FILE_BUCKET });
  await storage.onModuleInit();
  return { storage, dispose: () => Promise.resolve() };
}

async function disk(): Promise<StorageUnderTest> {
  const directory = await newTestStorageDirectory();
  const storage = new DiskFileStorage(directory);
  await storage.onModuleInit();
  return { storage, dispose: () => removeTestStorageDirectory(directory) };
}

/** A key as the files module makes them: a workspace's prefix, then a random name. */
function newKey(workspaceId = randomUUID()): string {
  return `workspaces/${workspaceId}/${randomUUID()}`;
}

async function stored(storage: FileStorage, key: string, bytes: Buffer): Promise<void> {
  await storage.put(key, Readable.from(bytes), bytes.length);
}

async function bytesOf(storage: FileStorage, key: string): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of await storage.read(key)) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

/** Reading finds nothing when there is nothing to read. */
async function isGone(storage: FileStorage, key: string): Promise<boolean> {
  return bytesOf(storage, key).then(
    () => false,
    () => true,
  );
}

/**
 * The file store's contract (CODING_STANDARDS §3, Liskov substitution): the server's disk
 * behaves as S3-compatible object storage does, so files move between them untouched (ADR 0023).
 */
describe.each([
  ['S3-compatible object storage', s3],
  ['the server’s disk', disk],
])('file storage: %s', (_name, open) => {
  let under: StorageUnderTest;
  let storage: FileStorage;
  beforeAll(async () => {
    under = await open();
    storage = under.storage;
  });
  afterAll(async () => {
    await under.dispose();
  });

  it('reads back exactly the bytes it was given', async () => {
    const key = newKey();
    const bytes = Buffer.from([0, 1, 2, 255, 254, 10, 13, 0]);

    await stored(storage, key, bytes);

    expect(await bytesOf(storage, key)).toEqual(bytes);
  });

  it('keeps an empty file', async () => {
    const key = newKey();

    await stored(storage, key, Buffer.alloc(0));

    expect(await bytesOf(storage, key)).toEqual(Buffer.alloc(0));
  });

  it('replaces what a key held when it is stored again', async () => {
    const key = newKey();
    await stored(storage, key, Buffer.from('first'));

    await stored(storage, key, Buffer.from('second, and longer'));

    expect(await bytesOf(storage, key)).toEqual(Buffer.from('second, and longer'));
  });

  it('fails to read a key that holds nothing', async () => {
    await expect(storage.read(newKey())).rejects.toThrow();
  });

  it('removes a file, and is not troubled to remove one that is already gone', async () => {
    const key = newKey();
    await stored(storage, key, Buffer.from('gone soon'));

    await storage.remove(key);
    await storage.remove(key);

    expect(await isGone(storage, key)).toBe(true);
  });

  it('removes every file under a prefix, and no file outside it', async () => {
    const workspaceId = randomUUID();
    const [inside, alsoInside] = [
      newKey(workspaceId),
      `workspaces/${workspaceId}/nested/${randomUUID()}`,
    ];
    const [beside, longerName] = [newKey(), `workspaces/${workspaceId}0/${randomUUID()}`];
    await Promise.all(
      [inside, alsoInside, beside, longerName].map((key) =>
        stored(storage, key, Buffer.from('bytes')),
      ),
    );

    await storage.removeAllUnder(`workspaces/${workspaceId}/`);

    expect(await Promise.all([inside, alsoInside].map((key) => isGone(storage, key)))).toEqual([
      true,
      true,
    ]);
    expect(await bytesOf(storage, beside)).toEqual(Buffer.from('bytes'));
    expect(await bytesOf(storage, longerName)).toEqual(Buffer.from('bytes'));
  });

  it('is not troubled to remove everything under a prefix where nothing is', async () => {
    await expect(storage.removeAllUnder(`workspaces/${randomUUID()}/`)).resolves.toBeUndefined();
  });
});

/** What only the disk has to get right: where a key may lead, and a file never half-written. */
describe('file storage on the server’s disk: keeping to its directory', () => {
  let directory: string;
  let storage: DiskFileStorage;
  beforeAll(async () => {
    directory = await newTestStorageDirectory();
    storage = new DiskFileStorage(directory);
    await storage.onModuleInit();
  });
  afterAll(async () => {
    await removeTestStorageDirectory(directory);
  });

  it.each([
    ['climbs out of the directory', '../outside'],
    ['climbs out from within a workspace', 'workspaces/../../outside'],
    ['is an absolute path', '/etc/passwd'],
    ['names a drive', 'C:/Windows/win.ini'],
    ['uses a backslash', 'workspaces\\one\\file'],
    ['has an empty part', 'workspaces//file'],
    ['names the directory itself', '.'],
    ['is empty', ''],
    ['ends in a slash', 'workspaces/one/'],
    ['holds a null byte', 'workspaces/one\u0000/file'],
    ['holds a space', 'workspaces/one file'],
    ['starts a part with a dot', 'workspaces/.hidden'],
    ['reaches the directory of half-written files', '.writing/file'],
  ])('refuses a key that %s', async (_why, key) => {
    await expect(stored(storage, key, Buffer.from('x'))).rejects.toThrow(/key/i);
    await expect(storage.read(key)).rejects.toThrow(/key/i);
    await expect(storage.remove(key)).rejects.toThrow(/key/i);
  });

  it.each(['', '.', '..', '../outside', '/', 'workspaces/../..', '.writing/'])(
    'refuses to remove everything under the prefix %j, which would reach beyond one workspace’s files',
    async (prefix) => {
      await expect(storage.removeAllUnder(prefix)).rejects.toThrow(/prefix/i);
    },
  );

  it('leaves a neighbouring file alone when a key tries to climb to it', async () => {
    const neighbour = join(directory, '..', 'neighbour.txt');
    await writeFile(neighbour, 'not Omniva’s');

    await expect(storage.remove('../neighbour.txt')).rejects.toThrow();

    expect(await readFile(neighbour, 'utf8')).toBe('not Omniva’s');
    await removeTestStorageDirectory(neighbour);
  });

  it('does not follow a link inside the directory to a place outside it', async () => {
    const outside = await newTestStorageDirectory();
    await writeFile(join(outside, 'secret.txt'), 'outside');
    await mkdir(join(directory, 'workspaces'), { recursive: true });
    await symlink(outside, join(directory, 'workspaces', 'linked'), 'junction');

    await expect(storage.read('workspaces/linked/secret.txt')).rejects.toThrow();
    await expect(storage.remove('workspaces/linked/secret.txt')).rejects.toThrow();
    await expect(storage.removeAllUnder('workspaces/linked/')).rejects.toThrow();

    expect(await readFile(join(outside, 'secret.txt'), 'utf8')).toBe('outside');
    await removeTestStorageDirectory(outside);
  });

  it('stores nothing, and leaves nothing half-written, when the body fails part-way', async () => {
    const key = newKey();
    const failing = Readable.from(
      (async function* () {
        yield Buffer.from('some of the bytes');
        await sleep(20);
        throw new Error('The uploader went away');
      })(),
    );

    await expect(storage.put(key, failing, 1000)).rejects.toThrow();

    expect(await isGone(storage, key)).toBe(true);
    expect(await leftovers(directory)).toEqual([]);
  });

  it('stores nothing, and leaves nothing half-written, when the body is shorter than it was said to be', async () => {
    const key = newKey();

    await expect(storage.put(key, Readable.from(Buffer.from('short')), 100)).rejects.toThrow();

    expect(
      await storage.read(key).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    expect(await leftovers(directory)).toEqual([]);
  });

  it('stores nothing when the body is longer than it was said to be', async () => {
    const key = newKey();

    await expect(storage.put(key, Readable.from(Buffer.from('far too long')), 3)).rejects.toThrow();

    expect(
      await storage.read(key).then(
        () => false,
        () => true,
      ),
    ).toBe(true);
    expect(await leftovers(directory)).toEqual([]);
  });

  it('shows a file under its key only once it is whole, never part-written', async () => {
    const key = newKey();
    await stored(storage, key, Buffer.from('the old bytes'));
    let readDuringWrite: Buffer | undefined;
    const slowBody = Readable.from(
      (async function* () {
        yield Buffer.from('the new ');
        readDuringWrite = await bytesOf(storage, key);
        yield Buffer.from('bytes');
      })(),
    );

    await storage.put(key, slowBody, 'the new bytes'.length);

    expect(readDuringWrite).toEqual(Buffer.from('the old bytes'));
    expect(await bytesOf(storage, key)).toEqual(Buffer.from('the new bytes'));
  });

  it('keeps files readable to its own process only', async () => {
    const key = newKey();

    await stored(storage, key, Buffer.from('private'));

    const { mode } = await stat(join(directory, ...key.split('/')));
    // The permission bits mean little on Windows, where the check is skipped.
    if (process.platform !== 'win32') expect(mode & 0o077).toBe(0);
  });
});

/** Every file left under the directory's area for files being written. */
async function leftovers(directory: string): Promise<string[]> {
  return readdir(join(directory, '.writing')).catch(() => []);
}
