import { foldedText } from '@omniva/domain-rules';
import { builtInTypeNames, type TypeDefinition } from '@omniva/schemas';

/**
 * Whether the name is already one of a built-in Type or of a Type the workspace made, ignoring
 * case and surrounding spaces. Types that already share a name are left as they are; this only
 * judges a new name.
 */
export function isTypeNameTaken(name: string, custom: readonly TypeDefinition[]): boolean {
  const folded = foldedText(name);
  const taken = [...builtInTypeNames(), ...custom.flatMap((type) => type.name ?? [])];
  return taken.some((other) => foldedText(other) === folded);
}
