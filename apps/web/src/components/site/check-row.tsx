import type { ReactNode } from 'react';

/** A promise Omniva keeps: a row with a green tick, used on Pricing and Privacy. */
export function CheckRow({ children }: { readonly children: ReactNode }) {
  return (
    <li className="bg-card border-outline shadow-row text-label flex items-center gap-3.5 rounded-[16px] border-2 px-5 py-4">
      <span
        aria-hidden="true"
        className="bg-success-tint text-success border-outline shadow-card text-label flex size-7.5 shrink-0 items-center justify-center rounded-full border-2"
      >
        {'✓'}
      </span>
      <span>{children}</span>
    </li>
  );
}
