import type { ReactNode } from 'react';

/** The stroke icons the navigation uses, drawn as in the chosen mockups (ADR 0022). */
export type NavIconName =
  'overview' | 'capture' | 'inbox' | 'calendar' | 'recurring' | 'activity' | 'search' | 'digest';

const PATHS: Record<NavIconName, ReactNode> = {
  overview: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  capture: <path d="M12 5v14M5 12h14" />,
  inbox: (
    <>
      <path d="M4 13h4l2 3h4l2-3h4" />
      <path d="M5 5h14l1 8v6H4v-6z" />
    </>
  ),
  calendar: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </>
  ),
  recurring: (
    <>
      <path d="M4 12a8 8 0 0 1 14-5.3L20 9" />
      <path d="M20 4v5h-5" />
      <path d="M20 12a8 8 0 0 1-14 5.3L4 15" />
      <path d="M4 20v-5h5" />
    </>
  ),
  activity: <path d="M3 12h4l3-8 4 16 3-8h4" />,
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-5-5" />
    </>
  ),
  digest: (
    <>
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 7l10 7 10-7" />
    </>
  ),
};

export function NavIcon({ name }: { readonly name: NavIconName }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="shrink-0"
    >
      {PATHS[name]}
    </svg>
  );
}

/** The Omniva mark: two overprinted riso circles, teal and sunflower. */
export function OmnivaMark() {
  return (
    <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true" className="shrink-0">
      <circle cx="14" cy="17" r="11" fill="var(--primary)" style={{ mixBlendMode: 'multiply' }} />
      <circle
        cx="21"
        cy="17"
        r="11"
        fill="var(--area-assets)"
        style={{ mixBlendMode: 'multiply' }}
      />
    </svg>
  );
}
