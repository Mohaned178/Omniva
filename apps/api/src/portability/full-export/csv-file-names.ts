/** The start of a custom Type's key, before its id. */
export const CUSTOM_TYPE_PREFIX = 'custom_';
const SUFFIX_LENGTH = 4;
/** Characters a file name cannot hold on Windows, macOS or Linux. */
const UNSAFE = /[\\/:*?"<>|]/g;
const CONTROL = /\p{Cc}/gu;
const MAX_NAME_LENGTH = 80;

/** A Type that has a spreadsheet, as named in the app. */
export interface NamedType {
  readonly typeKey: string;
  readonly name: string;
  readonly isCustom: boolean;
}

/**
 * The file name of each Type's spreadsheet: the Type's name, so `Vehicle.csv`. A built-in Type
 * keeps its name; a custom Type whose name clashes with another (spelling in capitals aside)
 * gets a dash and the first characters of its id, longer until it is its own.
 */
export function csvFileNamesOf(types: readonly NamedType[]): ReadonlyMap<string, string> {
  const baseOf = (type: NamedType): string => safeNameOf(type.name, type.typeKey);
  const counts = new Map<string, number>();
  for (const type of types) {
    const key = baseOf(type).toLowerCase();
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const taken = new Set<string>();
  const names = new Map<string, string>();
  const ordered = [...types].sort((a, b) => Number(a.isCustom) - Number(b.isCustom));
  for (const type of ordered) {
    const base = baseOf(type);
    const clashes = (counts.get(base.toLowerCase()) ?? 0) > 1;
    const name = clashes && type.isCustom ? withSuffix(base, type.typeKey, taken) : base;
    taken.add(name.toLowerCase());
    names.set(type.typeKey, `${name}.csv`);
  }
  return names;
}

function withSuffix(base: string, typeKey: string, taken: ReadonlySet<string>): string {
  const id = typeKey.startsWith(CUSTOM_TYPE_PREFIX)
    ? typeKey.slice(CUSTOM_TYPE_PREFIX.length)
    : typeKey;
  for (let length = SUFFIX_LENGTH; length < id.length; length += 1) {
    const candidate = `${base}-${id.slice(0, length)}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${base}-${id}`;
}

function safeNameOf(name: string, fallback: string): string {
  const cleaned = name
    .replace(CONTROL, '_')
    .replace(UNSAFE, '_')
    .trim()
    .replace(/^\.+|\.+$/g, '')
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return cleaned === '' ? fallback : cleaned;
}
