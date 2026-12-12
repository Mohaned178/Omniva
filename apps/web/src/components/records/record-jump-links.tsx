'use client';

import { useTranslations } from 'next-intl';

export interface JumpSection {
  readonly id: string;
  readonly label: string;
}

/**
 * "Jump to": one in-page link for each section the page has, in the order of the page's cards.
 * On a phone the row scrolls sideways, so every section stays one tap away.
 */
export function RecordJumpLinks({ sections }: { readonly sections: readonly JumpSection[] }) {
  const t = useTranslations('records.page');
  return (
    <ul
      aria-label={t('jumpTo')}
      className="print:hidden -mx-1 flex gap-2 overflow-x-auto px-1 pb-1 lg:-mb-1"
    >
      {sections.map(({ id, label }) => (
        <li key={id} className="shrink-0">
          <a
            href={`#${id}`}
            className="border-border bg-card text-foreground text-label hover:bg-muted inline-flex h-11 items-center rounded-full border-2 px-3 md:h-[34px]"
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  );
}
