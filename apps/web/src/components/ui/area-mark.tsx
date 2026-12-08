import type { LifeModule } from '@omniva/schemas';
import { areaInk } from '@/lib/modules';
import { cn } from '@/lib/utils';

/**
 * An area's mark: its ink in an ink-bordered square, never the area's only signal (the name sits
 * beside it). The tile is the 44px version with the area's letter, in the area's tint and deep ink.
 */
export function AreaMark({
  module,
  className,
}: {
  readonly module: LifeModule;
  readonly className?: string | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="area-mark"
      className={cn('border-outline size-3.5 shrink-0 rounded-[4px] border-2', className)}
      style={{ background: areaInk(module, 'fill') }}
    />
  );
}

export function AreaTile({
  module,
  letter,
  className,
}: {
  readonly module: LifeModule;
  /** The first letter of the area's or record's name. */
  readonly letter: string;
  readonly className?: string | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      data-slot="area-tile"
      className={cn(
        'border-outline font-display flex size-11 shrink-0 items-center justify-center rounded-[10px] border-2 text-lg font-extrabold',
        className,
      )}
      style={{ background: areaInk(module, 'tint'), color: areaInk(module, 'deep') }}
    >
      {letter.slice(0, 1).toUpperCase()}
    </span>
  );
}
