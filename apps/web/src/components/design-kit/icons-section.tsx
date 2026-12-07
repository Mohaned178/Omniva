import {
  Activity,
  Archive,
  Bell,
  Calendar,
  Check,
  Circle,
  Clock,
  Diamond,
  File,
  History,
  House,
  Inbox,
  LayoutGrid,
  Link,
  Loader,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  TriangleAlert,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { KitSection } from './kit-parts';

/** Lucide's own names: identifiers a developer searches for, so not copy. */
const ICONS: readonly (readonly [string, LucideIcon])[] = [
  ['Calendar', Calendar],
  ['Clock', Clock],
  ['History', History],
  ['LayoutGrid', LayoutGrid],
  ['Wallet', Wallet],
  ['File', File],
  ['Link', Link],
  ['Inbox', Inbox],
  ['RefreshCw', RefreshCw],
  ['Mail', Mail],
  ['Search', Search],
  ['Bell', Bell],
  ['House', House],
  ['Activity', Activity],
  ['Menu', Menu],
  ['Plus', Plus],
  ['Check', Check],
  ['X', X],
  ['TriangleAlert', TriangleAlert],
  ['ShieldCheck', ShieldCheck],
  ['Loader', Loader],
  ['Archive', Archive],
  ['Circle', Circle],
  ['Diamond', Diamond],
];

export function IconsSection() {
  return (
    <KitSection name="icons">
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {ICONS.map(([name, Icon]) => (
          <li
            key={name}
            className="bg-card border-divider-soft flex items-center gap-3 rounded-xl border-2 px-3 py-3"
          >
            <Icon aria-hidden="true" focusable="false" size={22} strokeWidth={1.8} />
            <code className="text-secondary">{name}</code>
          </li>
        ))}
      </ul>
    </KitSection>
  );
}
