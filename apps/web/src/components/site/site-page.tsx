import type { ReactNode } from 'react';

/**
 * The body of a public page (Figma: 1120 wide at 1440, padded 56 / 160 / 88, 32 between its
 * parts). It centres and limits itself, so it looks the same whatever width the layout gives it.
 */
export function SitePage({ children }: { readonly children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-360 flex-col gap-8 px-4 pt-8 pb-14 sm:px-10 sm:pt-10 lg:px-16 lg:pt-14 lg:pb-22 xl:px-40">
      {children}
    </div>
  );
}
