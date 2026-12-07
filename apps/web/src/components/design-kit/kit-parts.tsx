import type { ReactNode } from 'react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

export const KIT_SECTIONS = [
  'tokens',
  'icons',
  'marks',
  'lists',
  'actions',
  'fields',
  'states',
  'art',
  'time',
] as const;
export type KitSectionName = (typeof KIT_SECTIONS)[number];

/** A titled part of the kit, so the page reads as a reference with a list of sections at the top. */
export function KitSection({
  name,
  children,
}: {
  readonly name: KitSectionName;
  readonly children: ReactNode;
}) {
  const t = useTranslations('designKit.section');
  return (
    <section id={`kit-${name}`} aria-labelledby={`kit-${name}-title`} className="grid gap-8">
      <header className="border-outline grid gap-1.5 border-b-2 pb-3">
        <h2 id={`kit-${name}-title`} className="font-display text-3xl leading-tight font-extrabold">
          {t(`${name}.title`)}
        </h2>
        <p className="text-muted-foreground">{t(`${name}.intro`)}</p>
      </header>
      {children}
    </section>
  );
}

/** One piece (or one state of it) under a small heading. */
export function KitDemo({
  title,
  note,
  className,
  children,
}: {
  readonly title: string;
  readonly note?: string;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <div className="grid gap-3">
      <h3 className="font-display text-card-title">{title}</h3>
      {note === undefined ? null : <p className="text-secondary text-muted-foreground">{note}</p>}
      <div className={cn('flex flex-wrap items-start gap-4', className)}>{children}</div>
    </div>
  );
}
