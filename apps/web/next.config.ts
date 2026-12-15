import { fileURLToPath } from 'node:url';
import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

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
  // Staging's noindex header is added by Caddy (deploy/Caddyfile), not here: headers set in this
  // file are fixed at build time, and one image is built once and promoted from staging to
  // production.
};

export default withNextIntl(nextConfig);
