import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

/**
 * The type-scale sizes in globals.css (`text-label`, `text-eyebrow`, ...). Without this,
 * tailwind-merge takes them for colours and drops one of `text-label text-foreground`.
 */
const TYPE_SCALE = [
  'hero',
  'site-hero',
  'site-title',
  'site-title-compact',
  'page-title',
  'card-title',
  'auth-title',
  'body',
  'secondary',
  'label',
  'button',
  'eyebrow',
];

const twMerge = extendTailwindMerge({
  extend: { classGroups: { 'font-size': [{ text: TYPE_SCALE }] } },
});

/** Joins class names, letting later Tailwind classes win (the shadcn/ui convention). */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
