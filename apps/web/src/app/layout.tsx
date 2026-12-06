import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import { Bricolage_Grotesque, Plus_Jakarta_Sans } from 'next/font/google';
import type { ReactNode } from 'react';
import { Providers } from './providers';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('app');
  return {
    title: t('name'),
    // iOS adds a home-screen icon from this link, not from the manifest.
    icons: { apple: '/icons/icon-180.png' },
    appleWebApp: { capable: true, title: 'Omniva' },
  };
}

// Served from Omniva's own origin by next/font: no request reaches a font provider.
const headingFont = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600', '800'],
  variable: '--font-heading',
  display: 'swap',
});
const bodyFont = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-body',
  display: 'swap',
});

// Next needs a literal here, so this repeats --background in globals.css: keep the two in step.
export const viewport: Viewport = { themeColor: '#f5efe3' };

export default async function RootLayout({ children }: { readonly children: ReactNode }) {
  const locale = await getLocale();
  return (
    <html lang={locale} dir="ltr" className={`${headingFont.variable} ${bodyFont.variable}`}>
      <body>
        <NextIntlClientProvider>
          <Providers>{children}</Providers>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
