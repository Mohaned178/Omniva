'use client';

import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, type SyntheticEvent, useEffect, useState } from 'react';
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

/** Which search field takes the shortcut: the page's own field when it has one, else the sidebar's. */
const SEARCH_FIELD_SELECTOR = {
  page: 'input[data-search-field="page"]',
  sidebar: 'input[data-search-field="sidebar"]',
} as const;

/** The field Ctrl K or Cmd K should focus: the first one that shows (a phone hides both). */
function visibleSearchField(): HTMLInputElement | null {
  for (const selector of [SEARCH_FIELD_SELECTOR.page, SEARCH_FIELD_SELECTOR.sidebar]) {
    const field = document.querySelector<HTMLInputElement>(selector);
    if (field !== null && field.offsetParent !== null) return field;
  }
  return null;
}

const SEARCH_BOX_LOOK = {
  sidebar:
    'bg-card border-border focus-within:border-outline has-focus-visible:outline-solid has-focus-visible:outline-outline hidden items-center gap-2 rounded-md border-2 px-3 py-[9px] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 md:flex',
  page: 'bg-card border-outline has-focus-visible:outline-solid has-focus-visible:outline-outline hidden w-[300px] items-center gap-2.5 rounded-md border-2 px-3.5 py-[11px] has-focus-visible:outline-3 has-focus-visible:outline-offset-2 md:flex',
} as const;

/**
 * A search field with its "Ctrl K" hint (Figma "Search"). Enter goes to the search page with the
 * words; Ctrl K or Cmd K, from anywhere, moves focus into the field: the page's own when it has
 * one, otherwise the sidebar's. Not on a phone, where the top bar's search button leads to the
 * search page.
 */
export function SearchBox({
  where,
  label,
  placeholder,
  hint,
  icon,
}: {
  readonly where: 'sidebar' | 'page';
  /** Names the search landmark; each field on a page needs its own name. */
  readonly label: string;
  readonly placeholder: string;
  readonly hint: string;
  /** Shown before the field, in the header's. */
  readonly icon?: ReactNode;
}) {
  const router = useRouter();
  const [text, setText] = useState('');

  function run(event: SyntheticEvent): void {
    event.preventDefault();
    const words = text.trim();
    if (words !== '') router.push(searchPath({ q: words }));
  }

  return (
    <form role="search" aria-label={label} onSubmit={run} className={SEARCH_BOX_LOOK[where]}>
      {icon}
      <input
        type="search"
        data-search-field={where}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
        placeholder={placeholder}
        aria-label={label}
        aria-keyshortcuts="Control+K Meta+K"
        className="text-body placeholder:text-faint-foreground min-w-0 flex-1 bg-transparent leading-[23px] outline-none [&::-webkit-search-cancel-button]:hidden"
      />
      <kbd
        aria-hidden="true"
        className={
          where === 'page'
            ? 'text-secondary text-muted-foreground bg-muted rounded-md px-1.5 font-sans'
            : 'text-secondary text-faint-foreground font-sans'
        }
      >
        {hint}
      </kbd>
    </form>
  );
}

/** The sidebar's search field. It also owns the one Ctrl K handler, so there is never a second. */
export function SidebarSearch() {
  const t = useTranslations('appShell.nav');

  useEffect(() => {
    function focusOnShortcut(event: KeyboardEvent): void {
      const field = visibleSearchField();
      // Hidden on a phone: leave the key to the browser.
      if (field === null || !isSearchShortcut(event)) return;
      event.preventDefault();
      field.focus();
      field.select();
    }
    window.addEventListener('keydown', focusOnShortcut);
    return () => {
      window.removeEventListener('keydown', focusOnShortcut);
    };
  }, []);

  return (
    <SearchBox
      where="sidebar"
      label={t('search')}
      placeholder={t('search')}
      hint={t('searchHint')}
    />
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
