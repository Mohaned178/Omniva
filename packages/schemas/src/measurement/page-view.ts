import { z } from 'zod';

/** The public website's pages whose views are counted (spec, Measurement). */
export const PUBLIC_PAGES = [
  'home',
  'features',
  'how-it-works',
  'pricing',
  'faq',
  'privacy',
] as const;
export const PublicPageSchema = z.enum(PUBLIC_PAGES);
export type PublicPage = z.infer<typeof PublicPageSchema>;

/** One view of a public page, counted without cookies: the page and nothing about the visitor. */
export const PageViewSchema = z.strictObject({ page: PublicPageSchema }).meta({ id: 'PageView' });
export type PageView = z.infer<typeof PageViewSchema>;
