/**
 * Four riso circles printed over one another, anchored bottom right and clipped by the panel
 * they sit in (Figma "Overprint"). Each ink multiplies with the one beneath, so the overlaps
 * come out as a new colour. Decoration, so it is hidden from screen readers.
 */
const FRAME = 840;
/** Size and distance from the panel's right and bottom edges, in pixels. */
const CIRCLES = [
  { ink: 'var(--area-assets)', size: 300, right: 184, bottom: 66 },
  { ink: 'var(--area-subscriptions)', size: 240, right: 24, bottom: 176 },
  { ink: 'var(--area-travel)', size: 200, right: 224, bottom: 36 },
  { ink: 'var(--area-finance)', size: 230, right: -46, bottom: -4 },
] as const;

export function OverprintCircles() {
  return (
    <svg
      width={FRAME}
      height={FRAME}
      viewBox={`0 0 ${String(FRAME)} ${String(FRAME)}`}
      aria-hidden="true"
      focusable="false"
      className="pointer-events-none absolute -right-0.5 -bottom-0.5"
    >
      {CIRCLES.map(({ ink, size, right, bottom }) => (
        <circle
          key={ink}
          cx={FRAME - right - size / 2}
          cy={FRAME - bottom - size / 2}
          r={size / 2}
          fill={ink}
          opacity={0.85}
          style={{ mixBlendMode: 'multiply' }}
        />
      ))}
    </svg>
  );
}
