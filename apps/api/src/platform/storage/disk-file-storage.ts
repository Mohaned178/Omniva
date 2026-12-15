import { randomUUID } from 'node:crypto';
import { constants, createWriteStream } from 'node:fs';
import { access, mkdir, open, readdir, realpath, rename, rm, stat, unlink } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { Transform, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { OnModuleInit } from '@nestjs/common';
import { FileStorage } from './file-storage.js';

/** Where a file is written before it takes its place; keys cannot start with a dot, so none is one. */
const WRITING_DIRECTORY = '.writing';
/** A write that has been left this long was cut off by a crash. */
const ABANDONED_WRITE_AGE_MS = 60 * 60 * 1000;
const DIRECTORY_MODE = 0o700;
const FILE_MODE = 0o600;
/** One part of a key: no dot, space, slash or other mark to start it, none to climb or hide with. */
const KEY_PART = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
/** What the file system says when a path leads to nothing, or through something that is not a folder. */
const NOTHING_THERE = new Set(['ENOENT', 'ENOTDIR']);

/** A key or prefix that could lead outside the store's directory, or is not made of safe parts. */
export class UnsafeStorageKey extends Error {}

/**
 * The server's own disk, in one directory that the API and the worker share (ADR 0023). The
 * bytes it holds are already encrypted (EncryptedFileStorage); this keeps them in place.
 *
 * A key is a path of safe parts below the directory, and nothing else: no `..`, no absolute
 * path, no odd character. A file is written beside its place and moved there only once whole,
 * so a reader never sees half of one, and a crash leaves no broken file under a key.
 */
export class DiskFileStorage extends FileStorage implements OnModuleInit {
  private readonly directory: string;
  /** The directory with every link resolved, which no path may leave. */
  private realDirectory: string | undefined;

  constructor(directory: string) {
    super();
    this.directory = resolve(directory);
  }

  /** Makes the directory where it is missing, and fails clearly where it cannot be written. */
  async onModuleInit(): Promise<void> {
    try {
      await mkdir(join(this.directory, WRITING_DIRECTORY), {
        recursive: true,
        mode: DIRECTORY_MODE,
      });
      await access(this.directory, constants.W_OK);
    } catch (error) {
      throw new Error(
        `The file storage directory ${this.directory} cannot be written to: ${describe(error)}`,
        { cause: error },
      );
    }
    await this.removeAbandonedWrites();
  }

  async put(key: string, body: Readable, sizeBytes: number): Promise<void> {
    const target = this.pathOf(key);
    const root = await this.root();
    const writing = join(root, WRITING_DIRECTORY, randomUUID());
    try {
      await pipeline(
        body,
        exactlyBytes(sizeBytes),
        createWriteStream(writing, { flags: 'wx', mode: FILE_MODE }),
      );
      await makeDurable(writing);
      await mkdir(dirname(target), { recursive: true, mode: DIRECTORY_MODE });
      await this.assertInside(dirname(target));
      await rename(writing, target);
    } catch (error) {
      await rm(writing, { force: true });
      throw error;
    }
  }

  async read(key: string): Promise<Readable> {
    const path = this.pathOf(key);
    await this.root();
    const real = await realpath(path);
    await this.assertInside(real);
    const file = await open(real, 'r');
    if (!(await file.stat()).isFile()) {
      await file.close();
      throw Object.assign(new Error('Nothing is stored under the key.'), { code: 'ENOENT' });
    }
    return file.createReadStream();
  }

  async remove(key: string): Promise<void> {
    const path = this.pathOf(key);
    await this.root();
    if (!(await this.existsInside(dirname(path)))) return;
    await unlink(path).catch(ignoreNothingThere);
  }

  async removeAllUnder(prefix: string): Promise<void> {
    const path = this.pathOf(prefix, { isPrefix: true });
    await this.root();
    const endsAtFolder = prefix.endsWith('/');
    const folder = endsAtFolder ? path : dirname(path);
    if (!(await this.existsInside(folder))) return;
    if (endsAtFolder) return rm(folder, { recursive: true, force: true });
    // As in S3, a prefix may stop part-way through a name: `workspaces/ab` reaches `workspaces/abc/`.
    const names = await readdir(folder);
    const start = path.slice(folder.length + 1);
    await Promise.all(
      names
        .filter((name) => name.startsWith(start))
        .map((name) => rm(join(folder, name), { recursive: true, force: true })),
    );
  }

  /** The path a key stands for, or a refusal if it could stand for anywhere else. */
  private pathOf(key: string, { isPrefix = false } = {}): string {
    const parts = (isPrefix ? key.replace(/\/$/, '') : key).split('/');
    if (!parts.every((part) => KEY_PART.test(part))) {
      throw new UnsafeStorageKey(
        `The file store was given ${isPrefix ? 'a prefix' : 'a key'} that is not a safe path.`,
      );
    }
    return join(this.directory, ...parts);
  }

  private async root(): Promise<string> {
    this.realDirectory ??= await realpath(this.directory);
    return this.realDirectory;
  }

  /** Whether the folder exists; one that leads out of the directory by a link is refused. */
  private async existsInside(folder: string): Promise<boolean> {
    const real = await realpath(folder).catch(ignoreNothingThere);
    if (real === undefined) return false;
    await this.assertInside(real);
    return true;
  }

  private async assertInside(path: string): Promise<void> {
    const where = relative(await this.root(), await realpath(path));
    if (where.startsWith('..') || isAbsolute(where)) {
      throw new UnsafeStorageKey('The file store was given a path that leaves its directory.');
    }
  }

  private async removeAbandonedWrites(): Promise<void> {
    const writing = join(this.directory, WRITING_DIRECTORY);
    for (const name of await readdir(writing)) {
      const { mtimeMs } = await stat(join(writing, name)).catch(() => ({ mtimeMs: Date.now() }));
      if (Date.now() - mtimeMs > ABANDONED_WRITE_AGE_MS)
        await rm(join(writing, name), { force: true });
    }
  }
}

/** Passes the bytes on, and fails the write unless there are exactly `sizeBytes` of them. */
function exactlyBytes(sizeBytes: number): Transform {
  let seen = 0;
  return new Transform({
    transform(chunk: Buffer, _encoding, done) {
      seen += chunk.length;
      done(
        seen > sizeBytes ? new Error('The body is longer than it was said to be.') : null,
        chunk,
      );
    },
    flush(done) {
      done(seen === sizeBytes ? null : new Error('The body is shorter than it was said to be.'));
    },
  });
}

/** Has the system write the file to the disk itself before it is given its name. */
async function makeDurable(path: string): Promise<void> {
  const file = await open(path, 'r+');
  try {
    await file.sync();
  } finally {
    await file.close();
  }
}

function ignoreNothingThere(error: unknown): undefined {
  if (hasCode(error) && NOTHING_THERE.has(error.code)) return undefined;
  throw error;
}

function hasCode(error: unknown): error is { code: string } {
  return (
    typeof error === 'object' && error !== null && 'code' in error && typeof error.code === 'string'
  );
}

function describe(error: unknown): string {
  return hasCode(error) ? error.code : 'unknown error';
}
