/** The area inks a card can wear, as full class names so Tailwind finds them. */
const AREA_STYLES = {
  documents: {
    card: 'bg-(--area-documents-tint)',
    tile: 'bg-(--area-documents)',
    title: 'text-(--area-documents-deep)',
  },
  assets: {
    card: 'bg-(--area-assets-tint)',
    tile: 'bg-(--area-assets)',
    title: 'text-(--area-assets-deep)',
  },
  travel: {
    card: 'bg-(--area-travel-tint)',
    tile: 'bg-(--area-travel)',
    title: 'text-(--area-travel-deep)',
  },
  home: {
    card: 'bg-(--area-home-tint)',
    tile: 'bg-(--area-home)',
    title: 'text-(--area-home-deep)',
  },
  social: {
    card: 'bg-(--area-social-tint)',
    tile: 'bg-(--area-social)',
    title: 'text-(--area-social-deep)',
  },
  finance: {
    card: 'bg-(--area-finance-tint)',
    tile: 'bg-(--area-finance)',
    title: 'text-(--area-finance-deep)',
  },
} as const;

/** Without an area (the home page's cards) a card is plain paper with a teal title. */
const PLAIN_STYLE = {
  card: 'bg-card',
  tile: '',
  title: 'text-primary-deep',
};

export type FeatureArea = keyof typeof AREA_STYLES;

/** One feature of Omniva: a card tinted in an area's ink, whose title is a section of the page. */
export function FeatureCard({
  area,
  title,
  body,
}: {
  readonly area?: FeatureArea;
  readonly title: string;
  readonly body: string;
}) {
  const style = area === undefined ? PLAIN_STYLE : AREA_STYLES[area];
  return (
    <li
      className={`${style.card} border-outline shadow-card flex flex-col gap-2.5 rounded-[22px] border-2 p-6.5`}
    >
      {area === undefined ? null : (
        <span
          aria-hidden="true"
          className={`${style.tile} border-outline size-10 rounded-[12px] border-2`}
        />
      )}
      <h2 className={`${style.title} text-card-title`}>{title}</h2>
      <p className="text-body">{body}</p>
    </li>
  );
}
