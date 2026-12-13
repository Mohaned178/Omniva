import {
  Activity,
  Calendar,
  House,
  Inbox,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  Search,
  Settings,
} from '@/components/icons';
import type { RisoIconProps } from '@/components/icons';
import type { ComponentType } from 'react';
import { cn } from '@/lib/utils';

/** The navigation's icons, from the riso set (ADR 0022). */
export type NavIconName =
  | 'overview'
  | 'capture'
  | 'inbox'
  | 'calendar'
  | 'recurring'
  | 'activity'
  | 'search'
  | 'digest'
  | 'settings'
  | 'more';

const ICONS: Readonly<Record<NavIconName, ComponentType<RisoIconProps>>> = {
  overview: House,
  capture: Plus,
  inbox: Inbox,
  calendar: Calendar,
  recurring: RefreshCw,
  activity: Activity,
  search: Search,
  digest: Mail,
  settings: Settings,
  more: Menu,
};

/**
 * One icon, 20px as in the sidebar, with the set's stroke scaled to the size. The phone bar's
 * 22px icons come from `className` (`size-5.5 md:size-5`).
 */
export function NavIcon({
  name,
  className,
}: {
  readonly name: NavIconName;
  readonly className?: string;
}) {
  const Icon = ICONS[name];
  return (
    <Icon aria-hidden="true" focusable="false" size={20} className={cn('shrink-0', className)} />
  );
}
