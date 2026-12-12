import { useTranslations } from 'next-intl';
import { useId } from 'react';

/** Recovery codes, shown once: each signs in a single time in place of the app's code. */
export function RecoveryCodeList({ codes }: { readonly codes: readonly string[] }) {
  const t = useTranslations('security.recoveryCodes');
  const headingId = useId();
  return (
    <div
      aria-labelledby={headingId}
      role="group"
      className="space-y-2 border-border rounded-md border-2 p-4"
    >
      <p id={headingId} className="font-medium">
        {t('heading')}
      </p>
      <p className="text-muted-foreground text-secondary">{t('keepSafe')}</p>
      <ul className="grid grid-cols-2 gap-1 font-mono text-secondary">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
    </div>
  );
}
