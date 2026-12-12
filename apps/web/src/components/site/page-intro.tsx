export function PageIntro({
  heading,
  intro,
}: {
  readonly heading: string;
  readonly intro?: string;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      <h1 className="text-site-title-compact sm:text-site-title">{heading}</h1>
      {intro ? <p className="text-body text-muted-foreground">{intro}</p> : null}
    </div>
  );
}
