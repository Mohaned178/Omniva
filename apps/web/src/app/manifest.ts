import type { MetadataRoute } from 'next';
import { PAPER } from '@/lib/paper';
import { CAPTURE_PATH } from '@/lib/routes';

/**
 * What lets a phone add Omniva to its home screen (spec F67): the app opens on Quick add, so
 * capturing is one tap away. There is no offline mode (spec, Scope), so no service worker.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Omniva',
    short_name: 'Omniva',
    start_url: CAPTURE_PATH,
    scope: '/',
    display: 'standalone',
    // Literal colours, as a manifest cannot read CSS: both mirror the paper token (--background)
    // in globals.css.
    background_color: PAPER,
    theme_color: PAPER,
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
