import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Mascot } from '@/components/art/mascot';
import { cn } from '@/lib/utils';

/** The steps of the first session the user is told about; the document is part of the last. */
export const FIRST_SESSION_STEPS = { promise: 1, startingPoint: 2, questions: 3 } as const;
const STEP_COUNT = 3;

/** The screen title at Figma's 44px on desktop, 30px on a phone. */
export const SCREEN_TITLE_CLASS =
  'text-[30px] leading-[1.05] tracking-[-0.03em] sm:text-[30px] md:text-[44px] md:leading-[1.05]';

/** "Get started · step 2 of 3": the small label above a screen's title (Figma "Promise card"). */
export function StepEyebrow({ step }: { readonly step: number }) {
  const t = useTranslations('firstSession');
  return (
    <p className="text-primary-text text-eyebrow font-extrabold tracking-[0.1em] uppercase">
      {t('step', { step, total: STEP_COUNT })}
    </p>
  );
}

/**
 * The white card a screen of the first session sits on: an ink outline, a print shadow under
 * it, centred on the page. The mascot looks over its top right corner on a screen wide enough.
 */
export function FirstSessionCard({
  children,
  hasMascot = false,
  className,
}: {
  readonly children: ReactNode;
  readonly hasMascot?: boolean;
  readonly className?: string;
}) {
  return (
    <section
      className={cn(
        'bg-card border-outline relative mx-auto flex w-full max-w-[620px] flex-col gap-[18px] rounded-3xl border-2 p-5 shadow-[0_4px_0_var(--outline)] sm:p-10 md:mt-8',
        className,
      )}
    >
      {hasMascot ? (
        <Mascot size={120} className="absolute -end-5 -top-[50px] hidden sm:block" />
      ) : null}
      {children}
    </section>
  );
}
