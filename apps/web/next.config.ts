import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// The Next.js server never touches user data (ADR 0019): public pages show site settings only
// (the contact address) and app pages fetch everything from the API in the browser.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Staging holds synthetic data only; search engines are told to leave every page of it out.
  ...(process.env.OMNIVA_NO_INDEX === 'true' && {
    headers: () =>
      Promise.resolve([
        { source: '/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }] },
      ]),
  }),
};

export default withNextIntl(nextConfig);
