'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export type SiteNavItem = { readonly href: string; readonly label: string };

/** The Main navigation's links: the one for the page you are on says so (`aria-current`). */
export function SiteNav({
  items,
  label,
}: {
  readonly items: readonly SiteNavItem[];
  readonly label: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center gap-x-6.5 gap-y-0 xl:justify-center">
        {items.map(({ href, label: text }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={pathname === href ? 'page' : undefined}
              className="text-label inline-flex min-h-11 items-center rounded-md hover:underline aria-[current=page]:underline aria-[current=page]:decoration-2 aria-[current=page]:underline-offset-4"
            >
              {text}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
