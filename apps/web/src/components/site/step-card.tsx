const TILE_INKS = [
  'bg-(--area-documents)',
  'bg-area-assets',
  'bg-(--area-finance)',
  'bg-(--area-travel)',
] as const;

/** One numbered step of How it works. */
export function StepCard({
  position,
  title,
  body,
}: {
  readonly position: number;
  readonly title: string;
  readonly body: string;
}) {
  return (
    <li className="bg-card border-outline shadow-card flex items-center gap-5.5 rounded-[22px] border-2 p-6">
      <span
        aria-hidden="true"
        className={`${TILE_INKS[position - 1]} border-outline shadow-row text-page-title flex size-16 shrink-0 items-center justify-center rounded-[18px] border-2`}
      >
        {position}
      </span>
      <div className="flex flex-col gap-1.5">
        <h2 className="text-card-title">{title}</h2>
        <p className="text-body text-muted-foreground">{body}</p>
      </div>
    </li>
  );
}
