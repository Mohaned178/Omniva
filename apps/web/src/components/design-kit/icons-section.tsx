import * as icons from '@/components/icons';
import type { RisoIcon } from '@/components/icons';
import { KitSection } from './kit-parts';

/** The whole set, by lucide's names: identifiers a developer searches for, so not copy. */
const ICONS = Object.entries(icons).filter(
  (entry): entry is [string, RisoIcon] => typeof entry[1] === 'function',
);

export function IconsSection() {
  return (
    <KitSection name="icons">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {ICONS.map(([name, Icon]) => (
          <li
            key={name}
            data-icon={name}
            className="bg-card border-divider-soft flex items-center gap-3 rounded-xl border-2 px-3 py-3"
          >
            <Icon aria-hidden="true" focusable="false" size={22} />
            <code className="text-secondary">{name}</code>
          </li>
        ))}
      </ul>
    </KitSection>
  );
}
