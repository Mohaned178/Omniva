import type { LifeModule } from '@omniva/schemas';
import { areaInk } from '@/lib/modules';

/** One feature of Omniva: a card tinted in an area's ink, whose title is a section of the page. */
export function FeatureCard({
  area,
  title,
  body,
}: {
  readonly area: LifeModule;
  readonly title: string;
  readonly body: string;
}) {
  return (
    <li
      className="border-outline shadow-card flex flex-col gap-2.5 rounded-[22px] border-2 p-6.5"
      style={{ background: areaInk(area, 'tint') }}
    >
      <span
        aria-hidden="true"
        className="border-outline size-10 rounded-[12px] border-2"
        style={{ background: areaInk(area, 'fill') }}
      />
      <h2 className="text-card-title" style={{ color: areaInk(area, 'deep') }}>
        {title}
      </h2>
      <p className="text-body">{body}</p>
    </li>
  );
}
