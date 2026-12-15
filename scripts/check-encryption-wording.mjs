// Fails when wording users can see implies end-to-end encryption. Omniva holds every Workspace
// key, so its encryption is not end-to-end and must never be described as such (ADR 0013).
// Comments are skipped: code may say what the encryption is not.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['apps/web/messages', 'apps/web/src', 'apps/api/src', 'packages/schemas/src/records'];
const SKIPPED_DIRECTORIES = new Set(['generated', 'node_modules']);
const CHECKED_FILE = /\.(json|tsx?)$/;
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/;
const IMPLIES_END_TO_END = [
  /end[\s-]+to[\s-]+end/i,
  /\bE2EE?\b/,
  /zero[\s-]+knowledge/i,
  /only you (can|could) (read|see|open|access|decrypt)/i,
  /(not even|even) (we|omniva) (can|could)/i,
  /(we|omniva) (can(no|')t|cannot|never) (read|see|open|access|decrypt)/i,
];

function* filesUnder(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) yield* filesUnder(path);
    } else if (CHECKED_FILE.test(entry.name)) {
      yield path;
    }
  }
}

const findings = ROOTS.flatMap((root) =>
  [...filesUnder(root)].flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) =>
        !COMMENT_LINE.test(line) && IMPLIES_END_TO_END.some((pattern) => pattern.test(line))
          ? [`${file}:${String(index + 1)}: ${line.trim()}`]
          : [],
      ),
  ),
);

if (findings.length > 0) {
  console.error(
    `Wording implies end-to-end encryption, which Omniva does not have:\n${findings.join('\n')}`,
  );
  process.exit(1);
}
console.log('No wording implies end-to-end encryption.');
