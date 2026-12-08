import type { LifeModule } from '@omniva/schemas';
import { useInbox } from '@/components/capture/capture-queries';
import { useOverview } from '@/components/overview/overview-queries';

/** How many Captures wait in the Inbox; 0 until the answer arrives. */
export function useInboxCount(): number {
  return useInbox().data?.length ?? 0;
}

/**
 * The records in use in each area, from the Overview's answer. An area with none, or one that
 * has not been answered yet, has no entry: the navigation shows no number for it.
 */
export function useAreaRecordCounts(): ReadonlyMap<LifeModule, number> {
  const overview = useOverview();
  return new Map((overview.data?.areas ?? []).map((area) => [area.module, area.recordCount]));
}
