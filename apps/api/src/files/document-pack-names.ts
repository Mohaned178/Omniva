const PATH_SEPARATORS = /[/\\]/g;
const FALLBACK_NAME = 'file';

/**
 * Each file with the name of its entry in a ZIP: its own name without any folder in it, and a
 * number added to the second and later files of one name (`scan.png`, `scan (2).png`), so no
 * entry replaces another.
 */
export function withEntryNames<File extends { readonly name: string }>(
  files: readonly File[],
): readonly (File & { readonly entryName: string })[] {
  const used = new Set<string>();
  return files.map((file) => {
    const name = file.name.replace(PATH_SEPARATORS, '_').trim() || FALLBACK_NAME;
    const entryName = firstUnused(name, used);
    used.add(entryName.toLowerCase());
    return { ...file, entryName };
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
