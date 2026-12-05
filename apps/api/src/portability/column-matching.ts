import { TITLE_TARGET, type ImportMapping, type TypeDefinition } from '@omniva/schemas';

/** Words a spreadsheet heading uses for the record's title, besides "title". */
const TITLE_HEADINGS: ReadonlySet<string> = new Set([TITLE_TARGET, 'name']);

/** A heading compared without case, spacing or punctuation: "Expiry date" is `expirydate`. */
function comparable(text: string): string {
  return text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

/**
 * What each heading most likely fills in, or null where nothing fits: the title by its name,
 * and a field by its key or by the label its Type gives it. A target is suggested for one
 * column only, the first that names it.
 */
export function suggestedTargets(
  type: TypeDefinition,
  headings: readonly string[],
): readonly (string | null)[] {
  const taken = new Set<string>();
  return headings.map((heading) => {
    const target = targetNamedBy(type, comparable(heading));
    if (target === undefined || taken.has(target)) return null;
    taken.add(target);
    return target;
  });
}

function targetNamedBy(type: TypeDefinition, heading: string): string | undefined {
  if (heading === '') return undefined;
  if (TITLE_HEADINGS.has(heading)) return TITLE_TARGET;
  return type.fields.find(
    ({ key, label }) =>
      comparable(key) === heading || (label !== undefined && comparable(label) === heading),
  )?.key;
}

/** The mapping the suggested targets make; null when no column is the title. */
export function suggestedMapping(
  targets: readonly (string | null)[],
): ImportMapping | null {
  const title = targets.indexOf(TITLE_TARGET);
  if (title < 0) return null;
  const fields = Object.fromEntries(
    targets.flatMap((target, index) =>
      target === null || target === TITLE_TARGET ? [] : [[target, index] as const],
    ),
  );
  return { title, fields };
}
