import type {
  AddedFromChecklist,
  AddFromChecklistRequest,
  Checklist,
  PriceHistory,
  RecurringView,
} from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * Under the records' own keys (`recordKeys.all` is their prefix), so any change to a record,
 * its price or its lifecycle refreshes what recurs and what a price has been.
 */
export const recurringKeys = {
  view: (workspaceId: string) => ['records', workspaceId, 'recurring'] as const,
  priceHistory: (workspaceId: string, recordId: string) =>
    ['records', workspaceId, 'price-history', recordId] as const,
  checklist: (workspaceId: string) => ['subscriptions-checklist', workspaceId] as const,
};

/** Every commitment that repeats, soonest renewal first, with what they come to. */
export function useRecurring() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: recurringKeys.view(workspaceId),
    queryFn: async (): Promise<RecurringView> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/recurring', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The recurring commitments could not be loaded');
      return data;
    },
  });
}

/** An Obligation's price history, with how its price moved over a year. */
export function usePriceHistory(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: recurringKeys.priceHistory(workspaceId, recordId),
    queryFn: async (): Promise<PriceHistory> => {
      const { data } = await api.GET(
        '/v1/workspaces/{workspaceId}/records/{recordId}/price-history',
        {
          params: { path: { workspaceId, recordId } },
        },
      );
      if (!data) throw new Error('The price history could not be loaded');
      return data;
    },
  });
}

/** The common services Omniva offers by name, to add many subscriptions at once. */
export function useChecklist() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: recurringKeys.checklist(workspaceId),
    queryFn: async (): Promise<Checklist> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/subscriptions/checklist', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The checklist could not be loaded');
      return data;
    },
    staleTime: Infinity,
  });
}

/** Adds the ticked services as subscriptions, without prices; says which the user already had. */
export function useAddFromChecklist() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (request: AddFromChecklistRequest): Promise<AddedFromChecklist> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/subscriptions/checklist', {
        params: { path: { workspaceId } },
        body: request,
      });
      if (!data) throw new Error('The checklist could not be added');
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
