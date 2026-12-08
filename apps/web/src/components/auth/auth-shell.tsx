import { useTranslations } from 'next-intl';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { LogoMark } from '@/components/app/app-logo';
import { OverprintCircles } from '@/components/art';
import { cn } from '@/lib/utils';

/** Which line the poster carries: the calm promise, or the one for people just signing up. */
export type AuthPromise = 'calm' | 'slips';

/** The link look the auth cards share: bold, deep teal, underlined. */
export const AUTH_LINK_CLASS_NAME =
  'text-label text-primary-text hover:text-primary-deep rounded-sm underline underline-offset-2';

function Logo() {
  const t = useTranslations('app');
  return (
    <Link href="/" className="flex w-fit items-center gap-2.5 rounded-sm">
      <LogoMark className="size-8 md:size-8" />
      <span className="font-display text-card-title">{t('name')}</span>
    </Link>
  );
}

/**
 * The frame around every auth card: the promise poster on a wide screen, the card centred in its
 * column, and the way back home (Figma "Sign in"). Below a wide screen the poster gives way and
 * the logo sits above the card.
 */
export function AuthShell({
  promise = 'calm',
  children,
}: {
  readonly promise?: AuthPromise;
  readonly children: ReactNode;
}) {
  const t = useTranslations('auth');
  return (
    <>
      <aside className="bg-paper-raised border-outline relative hidden min-h-[780px] flex-1 flex-col gap-[59px] overflow-hidden rounded-[22px] border-2 p-[46px] xl:flex">
        <Logo />
        <div className="flex max-w-[520px] flex-col gap-6">
          <p className="text-hero font-display tracking-[-0.06em]">
            {t(`promise.${promise}.title`)}
          </p>
          <p className="text-body max-w-[440px]">{t(`promise.${promise}.body`)}</p>
        </div>
        <OverprintCircles />
      </aside>
      <main className="flex w-full flex-col items-center justify-center gap-5 py-6 xl:w-[560px] xl:shrink-0 xl:py-0">
        <div className="xl:hidden">
          <Logo />
        </div>
        {children}
        <Link href="/" className="text-secondary text-muted-foreground rounded-sm hover:underline">
          <ArrowLeft aria-hidden="true" size={13} strokeWidth={1.5} className="me-1 inline" />
          {t('backHome')}
        </Link>
      </main>
    </>
  );
}

/**
 * The card in the form column. `form` cards (sign in, sign up) space their parts 20px apart;
 * the others, which carry less, 18px.
 */
export function AuthCard({
  isForm = false,
  className,
  children,
}: {
  readonly isForm?: boolean;
  readonly className?: string;
  readonly children: ReactNode;
}) {
  return (
    <section
      className={cn(
        'bg-card border-outline flex w-full max-w-[440px] flex-col rounded-[22px] border-2 p-6 shadow-[0_4px_0_var(--outline)] sm:p-9',
        isForm ? 'gap-5' : 'gap-[18px]',
        className,
      )}
    >
      {children}
    </section>
  );
}

/** The card's eyebrow, title and intro. Pass `title` as a node to make it the focused heading. */
export function AuthHeading({
  eyebrow,
  title,
  intro,
  isTight = false,
}: {
  readonly eyebrow?: string | undefined;
  readonly title: ReactNode;
  readonly intro?: string | undefined;
  /** Sign in and sign up draw the three parts 8px apart; the other cards 18px. */
  readonly isTight?: boolean;
}) {
  return (
    <div className={cn('flex flex-col', isTight ? 'gap-2' : 'gap-[18px]')}>
      {eyebrow ? <p className="text-eyebrow text-primary-text uppercase">{eyebrow}</p> : null}
      {title}
      {intro ? <p className="text-body text-muted-foreground">{intro}</p> : null}
    </div>
  );
}

/**
 * The card's title, 36px. Figma sets Bricolage at its large optical size, which is narrower
 * than the cut the app loads, so the tracking is a little tighter here (and on the poster's
 * promise) to make lines measure and break as drawn.
 */
export const AUTH_TITLE_CLASS_NAME =
  'text-[36px] leading-[1.05] font-extrabold tracking-[-0.046em] sm:text-[36px]';

export function AuthTitle({ children }: { readonly children: ReactNode }) {
  return <h1 className={AUTH_TITLE_CLASS_NAME}>{children}</h1>;
}
