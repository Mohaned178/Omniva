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

/** The module a path segment names, or undefined when it names none the app shows. */
export function appModuleOf(segment: string): LifeModule | undefined {
  const parsed = LifeModuleSchema.safeParse(segment);
  return parsed.success && APP_MODULES.includes(parsed.data) ? parsed.data : undefined;
}
