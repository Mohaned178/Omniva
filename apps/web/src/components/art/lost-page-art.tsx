/** Three overlapping overprint circles for the 404 page: sunflower, pink and teal, multiplied. */
export function LostPageArt({ className }: { readonly className?: string }) {
  const multiply = { mixBlendMode: 'multiply' } as const;
  return (
    <svg
      width="260"
      height="180"
      viewBox="0 0 260 180"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <circle cx="70" cy="90" r="70" fill="var(--area-assets)" opacity="0.85" style={multiply} />
      <circle
        cx="170"
        cy="60"
        r="60"
        fill="var(--area-subscriptions)"
        opacity="0.85"
        style={multiply}
      />
      <circle cx="145" cy="125" r="55" fill="var(--primary)" opacity="0.85" style={multiply} />
    </svg>
  );
}
