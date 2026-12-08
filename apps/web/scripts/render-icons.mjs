// Regenerates the home-screen PNGs from src/app/icon.svg (the Figma logo: one teal circle on paper).
// Run: node apps/web/scripts/render-icons.mjs   (needs Playwright's Chromium).
// The mark spans 62% of the width, inside the 80% maskable safe zone, so one source serves
// both the "any" and the maskable icons.
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('..', import.meta.url));
const svg = readFileSync(`${root}src/app/icon.svg`, 'utf8');
const targets = [
  ['public/icons/icon-192.png', 192],
  ['public/icons/icon-512.png', 512],
  ['public/icons/icon-maskable-512.png', 512],
  ['src/app/apple-icon.png', 180],
];

mkdirSync(`${root}public/icons`, { recursive: true });
const browser = await chromium.launch();
try {
  for (const [file, size] of targets) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>html,body{margin:0;background:#F5EFE3}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
    );
    await page.screenshot({ path: `${root}${file}`, omitBackground: false });
    await page.close();
  }
} finally {
  await browser.close();
}
