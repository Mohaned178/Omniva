import type { ReactNode } from 'react';

/**
 * Every auth page: the paper, with the poster and the card side by side (AuthShell draws
 * both). The page decides which promise the poster carries.
 */
export default function AuthLayout({ children }: { readonly children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-screen max-w-[1440px] gap-8 p-4 xl:p-8">{children}</div>
  );
}
