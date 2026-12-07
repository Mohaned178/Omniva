import { Activity, Calendar, House, Inbox, Mail, Plus, Repeat, Search } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

/** The navigation's icons, from lucide-react (ADR 0022). */
export type NavIconName =
  'overview' | 'capture' | 'inbox' | 'calendar' | 'recurring' | 'activity' | 'search' | 'digest';

const ICONS: Readonly<Record<NavIconName, LucideIcon>> = {
  overview: House,
  capture: Plus,
  inbox: Inbox,
  calendar: Calendar,
  recurring: Repeat,
  activity: Activity,
  search: Search,
  digest: Mail,
};

export function NavIcon({ name }: { readonly name: NavIconName }) {
  const Icon = ICONS[name];
  return (
    <Icon aria-hidden="true" focusable="false" size={20} strokeWidth={1.75} className="shrink-0" />
  );
}
