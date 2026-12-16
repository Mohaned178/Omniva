import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

// On the free managed hosting (Vercel + Render, owner's decision of 16 Dec 2026) the API runs
// on another host, so the web server forwards /v1 to it: the browser still sees one origin,
// which the session cookie and the API's origin checks need. Unset everywhere else, where
// Caddy (or the dev setup) puts the API under the same origin.
const apiProxyUrl = process.env.OMNIVA_API_PROXY_URL;

// The Next.js server never touches user data (ADR 0019): public pages show site settings only
// (the contact address) and app pages fetch everything from the API in the browser.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The Docker image (apps/web/Dockerfile) runs the self-contained server in .next/standalone.
  // The workspace packages live above this folder, so tracing starts at the repository root.
  // Only the image build asks for it: `next start`, which the browser tests use, does not run a
  // standalone build.
  ...(process.env.OMNIVA_STANDALONE === 'true' && {
    output: 'standalone',
    outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)),
  }),
  ...(apiProxyUrl !== undefined && {
    rewrites: () =>
      Promise.resolve([{ source: '/v1/:path*', destination: `${apiProxyUrl}/v1/:path*` }]),
  }),
  // Staging's noindex header is added by Caddy (deploy/Caddyfile), not here: headers set in this
  // file are fixed at build time, and one image is built once and promoted from staging to
  // production.
};

export default withNextIntl(nextConfig);
