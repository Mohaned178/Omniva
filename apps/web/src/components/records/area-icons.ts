import {
  FileText,
  House,
  ListChecks,
  Package,
  Plane,
  Repeat,
  Shapes,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { LifeModule } from '@omniva/schemas';

/** The line icon of each area the app shows, for the titles of its list (decorative). */
const ICONS: Readonly<Partial<Record<LifeModule, LucideIcon>>> = {
  documents: FileText,
  assets: Package,
  subscriptions: Repeat,
  finance: Wallet,
  home: House,
  productivity: ListChecks,
  travel: Plane,
  social: Users,
  general: Shapes,
};

export function areaIconOf(module: LifeModule): LucideIcon {
  return ICONS[module] ?? Package;
}
