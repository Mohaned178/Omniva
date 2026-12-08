'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type SyntheticEvent, useEffect, useRef, useState } from 'react';
import { SEARCH_PATH, searchPath } from '@/lib/routes';
import { AddMenu } from './add-menu';
import { NavIcon } from './nav-icons';

/** The sidebar's teal "+ Add" button, which opens the Add menu (Figma "Add"). Not on a phone. */
export function SidebarAddButton() {
  const t = useTranslations('appShell.nav');
  return (
    <div className="hidden md:block">
      <AddMenu>
        <button
          type="button"
          className="bg-primary text-primary-foreground border-outline hover:bg-primary-deep text-button flex w-full items-center justify-center gap-2 rounded-md border-2 py-[11px] transition-colors"
        >
          <span aria-hidden="true">+</span>
          {t('add')}
        </button>
      </AddMenu>
    </div>
  );
}

/** Whether the key press is Ctrl K or Cmd K. */
function isSearchShortcut(event: KeyboardEvent): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'k';
}

/**
 * The sidebar's search field with its "Ctrl K" hint (Figma "Search"). Enter goes to the search
 * page with the words; Ctrl K or Cmd K, from anywhere, moves focus into the field. Not on a phone,
 * where the top bar's search button leads to the search page.
 */
export function SidebarSearch() {
  const t = useTranslations('appShell.nav');
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');

  useEffect(() => {
    function focusOnShortcut(event: KeyboardEvent): void {
      const field = input.current;
      // Hidden on a phone: leave the key to the browser.
      if (field === null || field.offsetParent === null || !isSearchShortcut(event)) return;
      event.preventDefault();
      field.focus();
      field.select();
    }
    window.addEventListener('keydown', focusOnShortcut);
    return () => {
      window.removeEventListener('keydown', focusOnShortcut);
    };
  }, []);

  function run(event: SyntheticEvent): void {
    event.preventDefault();
    const words = text.trim();
    if (words !== '') router.push(searchPath({ q: words }));
  }

  return (
    <form
      role="search"
      aria-label={t('search')}
      onSubmit={run}
      className="bg-card border-border focus-within:border-outline has-focus-visible:outline-outline hidden items-center gap-2 rounded-md border-2 px-3 py-[9px] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 md:flex"
    >
      <input
        ref={input}
        type="search"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        placeholder={t('search')}
        aria-label={t('search')}
        aria-keyshortcuts="Control+K Meta+K"
        className="text-body placeholder:text-faint-foreground min-w-0 flex-1 bg-transparent leading-[23px] outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd aria-hidden="true" className="text-secondary text-faint-foreground font-sans">
        {t('searchHint')}
      </kbd>
    </form>
  );
}

/** The phone top bar's search button: a link to the search page, with a 44px target. */
export function PhoneSearchLink() {
  const t = useTranslations('appShell.nav');
  return (
    <Link
      href={SEARCH_PATH}
      aria-label={t('search')}
      className="-my-2.25 -me-2.75 flex size-11 items-center justify-center rounded-md md:hidden"
    >
      <NavIcon name="search" className="size-5.5" />
    </Link>
  );
}
