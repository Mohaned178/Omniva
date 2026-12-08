import type { LifeModule } from '@omniva/schemas';
import { useTranslations } from 'next-intl';

/**
 * An area's name as the design shows it: the short one ("Assets"). Where the short name is all
 * that is visible but the full one is the area's name ("Assets & Possessions"), use `AreaName`.
 */
export function useShortAreaName(): (module: LifeModule) => string {
  const short = useTranslations('modulesShort');
  return (module) => short(module);
}

/**
 * The short name on screen, with the rest of the full name for a screen reader, so the visible
 * text stays inside the accessible name (WCAG 2.5.3, Label in Name). For a name that is a link's
 * text or a heading's; in running text the short name alone does.
 */
export function AreaName({ module }: { readonly module: LifeModule }) {
  const modules = useTranslations('modules');
  const short = useTranslations('modulesShort');
  const full = modules(module);
  const visible = short(module);
  const rest = full.startsWith(visible) ? full.slice(visible.length) : `, ${full}`;
  return (
    <>
      {visible}
      <span className="sr-only">{rest}</span>
    </>
  );
}
