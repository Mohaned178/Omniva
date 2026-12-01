import type { MoneyField, RecordView } from '@omniva/schemas';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/**
 * Records a new price as an ordinary change to the record, so its price history, All recurring
 * and its Activity Timeline all follow from the record itself. A change to `fields` replaces
 * them all, so the record is read afresh and only its price is changed.
 */
export function useRecordPriceChange(record: RecordView, cost: MoneyField) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const params = { path: { workspaceId, recordId: record.id } };

  return useMutation({
    mutationFn: async (minorUnits: number): Promise<void> => {
      const { data: current } = await api.GET('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params,
      });
      if (!current) throw new Error('The record could not be loaded');
      const { data } = await api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
        params,
        body: { fields: { ...current.fields, [cost.amountField]: minorUnits } },
      });
      if (!data) throw new Error('The new price could not be saved');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
  });
}
