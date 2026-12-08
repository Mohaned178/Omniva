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
} from 'lucide-react';
import type { LucideProps } from 'lucide-react';
import type { ComponentType } from 'react';
import { cn } from '@/lib/utils';

/** The navigation's icons, from lucide-react (ADR 0022), the Settings one as Figma draws it. */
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

/**
 * Figma's Settings icon: a small ring with eight rays, drawn on lucide's 24px grid and 2px stroke
 * so it scales and weighs like the others.
 */
function SettingsIcon({ size = 24, strokeWidth = 2, ...rest }: LucideProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...rest}
    >
      <circle cx="12" cy="12" r="3.5" />
      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
    </svg>
  );
}

const ICONS: Readonly<Record<NavIconName, ComponentType<LucideProps>>> = {
  overview: House,
  capture: Plus,
  inbox: Inbox,
  calendar: Calendar,
  recurring: RefreshCw,
  activity: Activity,
  search: Search,
  digest: Mail,
  settings: SettingsIcon,
  more: Menu,
};

/**
 * One icon, 20px as in the sidebar, with lucide's 2px stroke scaled to the size (1.67px, as in
 * Figma). The phone bar's 22px icons come from `className` (`size-5.5 md:size-5`).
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
