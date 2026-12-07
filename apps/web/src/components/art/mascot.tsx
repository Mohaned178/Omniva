/**
 * The mascot: a sunflower round face with an ink outline and a small calendar badge with a teal
 * tick. Used only on the welcome page, success moments and empty states. Decoration, so it is
 * hidden from screen readers (Figma "Mascot").
 */
export function Mascot({
  size = 160,
  className,
}: {
  readonly size?: number;
  readonly className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 160 160"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={className}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d="M72 23c27-3 55 12 58 41 3 28-14 56-45 63-27 6-55-8-60-37-5-30 17-64 47-67Z"
        fill="var(--area-assets)"
        stroke="var(--outline)"
        strokeWidth="4.7"
      />
      <ellipse cx="62" cy="75" rx="8.5" ry="11.5" fill="var(--outline)" />
      <ellipse cx="97" cy="75" rx="8.5" ry="11.5" fill="var(--outline)" />
      <circle cx="63" cy="70" r="3" fill="var(--card)" />
      <circle cx="98" cy="70" r="3" fill="var(--card)" />
      <path d="M66 100c8 7 20 7 28 0" stroke="var(--outline)" strokeWidth="4.7" />
      <ellipse cx="46" cy="94" rx="8" ry="4.5" fill="var(--area-subscriptions)" opacity="0.7" />
      <ellipse cx="114" cy="94" rx="8" ry="4.5" fill="var(--area-subscriptions)" opacity="0.7" />
      <rect
        x="92"
        y="97"
        width="43"
        height="38"
        rx="8"
        fill="var(--card)"
        stroke="var(--outline)"
        strokeWidth="3.8"
      />
      <path d="M92 109h43" stroke="var(--outline)" strokeWidth="3.8" />
      <path d="M104 94v7M123 94v7" stroke="var(--outline)" strokeWidth="3.8" />
      <path d="M104 121l6 6 11-11" stroke="var(--primary)" strokeWidth="3.8" />
    </svg>
  );
}
