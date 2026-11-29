import { Transform, type TransformCallback } from 'node:stream';

/** Passes bytes through and fails when there turn out to be more or fewer than declared. */
export class ExactlyBytes extends Transform {
  private seen = 0;
  wasWrongSize = false;

  constructor(private readonly expected: number) {
    super();
  }

  override _transform(chunk: Buffer, _encoding: BufferEncoding, done: TransformCallback): void {
    this.seen += chunk.length;
    if (this.seen > this.expected) {
      this.fail(done);
      return;
    }
    done(null, chunk);
  }

  override _flush(done: TransformCallback): void {
    if (this.seen !== this.expected) {
      this.fail(done);
      return;
    }
    done();
  }

  private fail(done: TransformCallback): void {
    this.wasWrongSize = true;
    done(new Error('The upload was not the size it said.'));
  }
}
