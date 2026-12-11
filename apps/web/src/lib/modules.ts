import { LifeModuleSchema, type LifeModule } from '@omniva/schemas';

/**
 * The modules with built-in Types in this release, in the order the navigation shows them. The
 * other life modules have no home in the app yet.
 */
export const APP_MODULES: readonly LifeModule[] = [
  'documents',
  'assets',
  'subscriptions',
  'finance',
  'home',
  'productivity',
  'travel',
  'social',
];

/**
 * The fallback home of a custom Type that fits no module (GLOSSARY.md, General area). It is not
 * one of the twelve, so the navigation and the Overview show it only once it has records.
 */
export const GENERAL_MODULE = 'general' satisfies LifeModule;

/** Every area that has a list page: the modules, then General. */
export const AREA_PAGES: readonly LifeModule[] = [...APP_MODULES, GENERAL_MODULE];

/** The module a path segment names, or undefined when it names none the app shows. */
export function appModuleOf(segment: string): LifeModule | undefined {
  const parsed = LifeModuleSchema.safeParse(segment);
  return parsed.success && AREA_PAGES.includes(parsed.data) ? parsed.data : undefined;
}

/** The three inks an area has in the stylesheet: its own, a light wash of it, and a deep one for text on the wash. */
export type AreaInkShade = 'fill' | 'tint' | 'deep';

/** The CSS colour of an area's ink, for the places that set it inline. */
export function areaInk(module: LifeModule, shade: AreaInkShade): string {
  return `var(--area-${module}${shade === 'fill' ? '' : `-${shade}`})`;
}
