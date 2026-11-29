import { Injectable } from '@nestjs/common';
import { once } from 'node:events';
import { connect, type Socket } from 'node:net';
import { AppConfig } from '../config/app-config.js';
import { MalwareScanner, type ScanVerdict } from './malware-scanner.js';

const INSTREAM_COMMAND = 'zINSTREAM\0';
const LENGTH_PREFIX_BYTES = 4;
/** clamd answers `stream: OK`, `stream: <signature> FOUND` or `... ERROR`, ending in NUL. */
const REPLY_END = 0;
const SCAN_TIMEOUT_MS = 120_000;

/** Scans through clamd's INSTREAM command over TCP. */
@Injectable()
export class ClamdScanner extends MalwareScanner {
  constructor(private readonly config: AppConfig) {
    super();
  }

  async scan(bytes: AsyncIterable<Uint8Array>): Promise<ScanVerdict> {
    const socket = connect(this.config.clamav.port, this.config.clamav.host);
    socket.setTimeout(SCAN_TIMEOUT_MS, () => socket.destroy(new Error('The scan timed out.')));
    const reply = readReply(socket);
    // clamd can answer early and close, such as when a file is over its size limit; the reply
    // is read below, so a failure here must not also surface as an unhandled rejection.
    reply.catch(() => undefined);
    try {
      await once(socket, 'connect');
      socket.write(INSTREAM_COMMAND);
      for await (const chunk of bytes) await writeChunk(socket, chunk);
      socket.write(Buffer.alloc(LENGTH_PREFIX_BYTES));
      return verdictOf(await reply);
    } finally {
      socket.destroy();
    }
  }
}

async function writeChunk(socket: Socket, chunk: Uint8Array): Promise<void> {
  const length = Buffer.alloc(LENGTH_PREFIX_BYTES);
  length.writeUInt32BE(chunk.length);
  socket.write(length);
  if (!socket.write(chunk)) await once(socket, 'drain');
}

function readReply(socket: Socket): Promise<string> {
  return new Promise((resolve, reject) => {
    const received: Buffer[] = [];
    socket.on('data', (data: Buffer) => {
      received.push(data);
      if (data.includes(REPLY_END)) resolve(Buffer.concat(received).toString('utf8'));
    });
    socket.on('error', reject);
    socket.on('close', () => {
      reject(new Error('clamd closed the connection without a verdict.'));
    });
  });
}

/** Only an explicit OK is clean; anything unrecognised is an error, never a pass. */
function verdictOf(reply: string): ScanVerdict {
  const text = reply.replaceAll('\0', '').trim();
  if (text.endsWith(' OK')) return 'clean';
  if (text.endsWith(' FOUND')) return 'infected';
  throw new Error('clamd could not scan the file.');
}
