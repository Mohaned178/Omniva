import { notFound } from 'next/navigation';
import { DesignKit } from '@/components/design-kit/design-kit';

// Read at request time, so the check is never baked into a build made under another mode.
export const dynamic = 'force-dynamic';

/**
 * The development-only design kit. A production build answers 404, so the kit is never reachable
 * where users are (plan section 3, group H). There is no sitemap or robots file to list it in.
 */
export default function DesignKitPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  return <DesignKit />;
}
