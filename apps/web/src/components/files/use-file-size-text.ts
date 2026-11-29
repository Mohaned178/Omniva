import { useTranslations } from 'next-intl';

const BYTES_PER_KILOBYTE = 1024;
const BYTES_PER_MEGABYTE = 1024 * 1024;

/** A file's size in the units people read, rounded up so a small file never shows as 0. */
export function useFileSizeText(): (bytes: number) => string {
  const t = useTranslations('files.size');
  return (bytes) =>
    bytes < BYTES_PER_MEGABYTE
      ? t('kilobytes', { count: Math.max(1, Math.ceil(bytes / BYTES_PER_KILOBYTE)) })
      : t('megabytes', { count: bytes / BYTES_PER_MEGABYTE });
}
