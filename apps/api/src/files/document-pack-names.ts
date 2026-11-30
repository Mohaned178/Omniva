const PATH_SEPARATORS = /[/\\]/g;
const FALLBACK_NAME = 'file';

/**
 * Names for the entries of a ZIP, one per file: a file's own name without any folder in it, and
 * a number added to the second and later files of one name (`scan.png`, `scan (2).png`), so no
 * entry replaces another.
 */
export function entryNamesOf(fileNames: readonly string[]): readonly string[] {
  const used = new Set<string>();
  return fileNames.map((fileName) => {
    const name = fileName.replace(PATH_SEPARATORS, '_').trim() || FALLBACK_NAME;
    const entry = firstUnused(name, used);
    used.add(entry.toLowerCase());
    return entry;
  });
}

function firstUnused(name: string, used: ReadonlySet<string>): string {
  const dot = name.lastIndexOf('.');
  const stem = dot > 0 ? name.slice(0, dot) : name;
  const extension = dot > 0 ? name.slice(dot) : '';
  let candidate = name;
  for (let copy = 2; used.has(candidate.toLowerCase()); copy += 1) {
    candidate = `${stem} (${String(copy)})${extension}`;
  }
  return candidate;
}
