import { getTranslations } from 'next-intl/server';

/** The companies that handle the data, in the order it travels: where it lives, then who helps. */
const PROCESSORS = ['oracle', 'cloudflare', 'brevo', 'sentry'] as const;

/** Privacy: which companies handle the data, where, and what each sees. */
export async function DataProcessors() {
  const t = await getTranslations('privacy.processors');
  return (
    <section aria-labelledby="processors" className="flex flex-col gap-4">
      <h2 id="processors" className="text-page-title">
        {t('heading')}
      </h2>
      <p className="text-body text-muted-foreground">{t('intro')}</p>
      <ul aria-label={t('listLabel')} className="flex flex-col gap-4">
        {PROCESSORS.map((id) => (
          <li
            key={id}
            className="bg-card border-outline shadow-row flex flex-col gap-1.5 rounded-[16px] border-2 px-5 py-4"
          >
            <p className="text-label">{t(`items.${id}.name`)}</p>
            <p className="text-body text-muted-foreground">{t(`items.${id}.what`)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
