'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';

/** Marks the page as printing only the codes, so the print styles drop everything else. */
const PRINTING_ATTRIBUTE = 'data-printing';
const PRINTING_VALUE = 'recovery-codes';

/** Recovery codes, shown once: each signs in a single time in place of the app's code. */
export function RecoveryCodeList({ codes }: { readonly codes: readonly string[] }) {
  const t = useTranslations('security.recoveryCodes');
  const headingId = useId();
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    if (!isPrinting) return;
    const root = document.documentElement;
    const finish = () => {
      root.removeAttribute(PRINTING_ATTRIBUTE);
      setIsPrinting(false);
    };
    window.addEventListener('afterprint', finish, { once: true });
    root.setAttribute(PRINTING_ATTRIBUTE, PRINTING_VALUE);
    window.print();
    return () => {
      window.removeEventListener('afterprint', finish);
      root.removeAttribute(PRINTING_ATTRIBUTE);
    };
  }, [isPrinting]);

  return (
    <div className="space-y-2">
      <div
        aria-labelledby={headingId}
        role="group"
        data-print-area
        className="space-y-2 border-border rounded-md border-2 p-4"
      >
        <p id={headingId} className="font-medium">
          {t('heading')}
        </p>
        <p data-print-hide className="text-muted-foreground text-secondary">
          {t('keepSafe')}
        </p>
        <ul className="grid grid-cols-2 gap-1 font-mono text-secondary">
          {codes.map((code) => (
            <li key={code}>{code}</li>
          ))}
        </ul>
      </div>
      <Button
        variant="outline"
        onClick={() => {
          setIsPrinting(true);
        }}
      >
        {t('print')}
      </Button>
    </div>
  );
}
