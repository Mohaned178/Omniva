import { cn } from '@/lib/utils';

/**
 * The logo's teal circle with its ink outline (Figma "Logo"): 26px on a phone, 28px from md, or
 * exactly `size` pixels (the public site header draws it at 30, its footer at 24).
 */
export function LogoMark({
  className,
  size,
}: {
  readonly className?: string;
  readonly size?: number;
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="logo-mark"
      className={cn(
        'bg-primary border-outline shrink-0 rounded-full border-2',
        size === undefined && 'size-6.5 md:size-7',
        className,
      )}
      style={size === undefined ? undefined : { width: size, height: size }}
    />
  );
}
