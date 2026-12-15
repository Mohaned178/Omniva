import { useTranslations } from 'next-intl';
import { cn } from '@/lib/utils';

/**
 * Where a message may have gone when it does not arrive. Omniva's email comes from a free
 * subdomain at first, which mail services sometimes file as spam (ADR 0023), so each page that
 * waits for an email says where else to look.
 */
export function SpamFolderNote({ className }: { readonly className?: string }) {
  const t = useTranslations('mail');
  return <p className={cn('text-secondary text-muted-foreground', className)}>{t('spamNote')}</p>;
}
