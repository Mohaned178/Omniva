import type { LifecycleState } from '@omniva/schemas';
import {
  Archive,
  Calendar,
  Check,
  Circle,
  CircleDashed,
  CircleDot,
  CircleOff,
  History,
  Minus,
  Package,
  PackageX,
  ShieldCheck,
  TriangleAlert,
} from '@/components/icons';
import type { ReactNode } from 'react';
import { StatusPill, type PillTone } from './status-pill';

type Look = Pick<Parameters<typeof StatusPill>[0], 'icon'> & { readonly tone: PillTone };

/** Quiet by default: colour only where it carries meaning (ending, expired, done). */
const LOOKS: Readonly<Record<LifecycleState | 'archived', Look>> = {
  owned: { tone: 'quiet', icon: Package },
  disposed: { tone: 'quiet', icon: PackageX },
  active: { tone: 'quiet', icon: CircleDot },
  ending: { tone: 'primary', icon: Minus },
  ended: { tone: 'quiet', icon: CircleOff },
  valid: { tone: 'quiet', icon: ShieldCheck },
  expired: { tone: 'destructive', icon: TriangleAlert },
  open: { tone: 'quiet', icon: Circle },
  done: { tone: 'success', icon: Check },
  upcoming: { tone: 'quiet', icon: Calendar },
  in_progress: { tone: 'quiet', icon: CircleDashed },
  past: { tone: 'quiet', icon: History },
  archived: { tone: 'quiet', icon: Archive },
};

/** A record's lifecycle state (or "archived") as a pill; the caller supplies the translated word. */
export function LifecyclePill({
  state,
  children,
}: {
  readonly state: LifecycleState | 'archived';
  readonly children: ReactNode;
}) {
  const { tone, icon } = LOOKS[state];
  return (
    <StatusPill tone={tone} icon={icon}>
      {children}
    </StatusPill>
  );
}
