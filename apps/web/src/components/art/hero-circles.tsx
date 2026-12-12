/**
 * The three riso circles behind the public home page's hero picture (Figma "Hero picture"):
 * sunflower, pink and green, printed over one another with multiply blending. On a phone they are
 * smaller and tucked into the corners of a box that clips them; from lg they sit as drawn.
 * Decoration, so hidden from screen readers.
 */
const CIRCLES = [
  {
    ink: 'var(--area-assets)',
    className:
      'end-[-24px] top-[-16px] size-[170px] xl:start-[299px] xl:end-auto xl:top-[-10px] xl:size-[260px]',
  },
  {
    ink: 'var(--area-subscriptions)',
    className: 'start-[-24px] top-[140px] size-[130px] xl:start-0 xl:top-[260px] xl:size-[200px]',
  },
  {
    ink: 'var(--area-finance)',
    className:
      'end-[-16px] bottom-[-16px] size-[110px] xl:start-[400px] xl:end-auto xl:top-[330px] xl:bottom-auto xl:size-[160px]',
  },
] as const;

export function HeroCircles() {
  return (
    <>
      {CIRCLES.map(({ ink, className }) => (
        <span
          key={ink}
          aria-hidden="true"
          data-slot="hero-circle"
          className={`pointer-events-none absolute rounded-full opacity-80 mix-blend-multiply ${className}`}
          style={{ background: ink }}
        />
      ))}
    </>
  );
}
