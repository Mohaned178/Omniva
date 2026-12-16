import { getTranslations } from 'next-intl/server';
import { contactEmail, SECURITY_ADVISORY_URL } from '@/lib/site-contact';

const LINK_CLASS_NAME = 'text-primary-text underline underline-offset-2';

/**
 * Who to write to about privacy and one's data, and how to report a security problem in
 * private. Shared by Privacy and Terms, so the two always say the same.
 */
export async function ContactSection() {
  const t = await getTranslations('contact');
  const email = await contactEmail();
  return (
    <section
      aria-labelledby="contact"
      className="bg-card border-outline shadow-card flex flex-col gap-3 rounded-[22px] border-2 p-6"
    >
      <h2 id="contact" className="text-card-title">
        {t('heading')}
      </h2>
      {email === undefined ? null : (
        <p className="text-body">
          {t('privacy')}{' '}
          <a href={`mailto:${email}`} className={LINK_CLASS_NAME}>
            {email}
          </a>
        </p>
      )}
      <p className="text-body">
        {t('security')}{' '}
        <a href={SECURITY_ADVISORY_URL} className={LINK_CLASS_NAME}>
          {t('securityLink')}
        </a>
      </p>
    </section>
  );
}
