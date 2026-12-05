import type { components } from '@omniva/api-client';
import type {
  DisposalState,
  Disposed,
  MaintenanceLogged,
  RecordView,
  WarrantyStatus,
} from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { linkKeys } from '@/components/links/link-queries';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** Query keys for what an Item adds to its page, so a change can refresh them with the record. */
const assetKeys = {
  warranty: (workspaceId: string, recordId: string) =>
    ['records', workspaceId, 'warranty', recordId] as const,
  disposal: (workspaceId: string, recordId: string) =>
    ['records', workspaceId, 'disposal', recordId] as const,
  claims: (workspaceId: string) => ['records', workspaceId, 'claims'] as const,
};

/**
 * What the API takes, as its generated client types it: the shared schemas allow an optional
 * value to be undefined, which the client's exact optional types do not.
 */
export type LogMaintenanceBody = components['schemas']['LogMaintenanceRequest'];
export type TrackClaimBody = components['schemas']['TrackClaimRequest'];
export type DisposeBody = components['schemas']['DisposeRequest'];

/** The tag that marks a Task as a claim (GLOSSARY.md, Claim). */
const CLAIM_TAG = 'claim';

/** Whether the Item is under warranty today. */
export function useWarranty(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: assetKeys.warranty(workspaceId, recordId),
    queryFn: async (): Promise<WarrantyStatus> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/warranty', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The warranty could not be loaded');
      return data;
    },
  });
}

/** What was said when the Item was disposed of, and the Obligations still to ask about. */
export function useDisposal(recordId: string) {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: assetKeys.disposal(workspaceId, recordId),
    queryFn: async (): Promise<DisposalState> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records/{recordId}/disposal', {
        params: { path: { workspaceId, recordId } },
      });
      if (!data) throw new Error('The disposal could not be loaded');
      return data;
    },
  });
}

/** Every Task tracking a claim, so an Item's page can show the ones linked to it. */
export function useClaims() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: assetKeys.claims(workspaceId),
    queryFn: async (): Promise<readonly RecordView[]> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/records', {
        params: { path: { workspaceId }, query: { tag: CLAIM_TAG, archived: false } },
      });
      if (!data) throw new Error('The claims could not be loaded');
      return data.records;
    },
  });
}

/**
 * Everything an Item's page shows refreshes after a change to the Item or what is linked to it:
 * its warranty, disposal, claims and cost of ownership are all under the records' key prefix.
 */
function useRefreshItem() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return async (): Promise<void> => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: linkKeys.all(workspaceId) }),
    ]);
  };
}

/** Logs work done to the Item, with what it cost. */
export function useLogMaintenance(recordId: string) {
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshItem();
  return useMutation({
    mutationFn: async (body: LogMaintenanceBody): Promise<MaintenanceLogged> => {
      const { data } = await api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/maintenance',
        { params: { path: { workspaceId, recordId } }, body },
      );
      if (!data) throw new Error('The work could not be logged');
      return data;
    },
    onSuccess: refresh,
  });
}

/** Tracks a claim for the Item. */
export function useTrackClaim(recordId: string) {
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshItem();
  return useMutation({
    mutationFn: async (body: TrackClaimBody): Promise<RecordView> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/claims', {
        params: { path: { workspaceId, recordId } },
        body,
      });
      if (!data) throw new Error('The claim could not be tracked');
      return data;
    },
    onSuccess: refresh,
  });
}

/** Disposes of the Item, and says that the Obligations linked to it are still to be asked about. */
export function useDispose(recordId: string) {
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshItem();
  return useMutation({
    mutationFn: async (body: DisposeBody): Promise<Disposed> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/records/{recordId}/disposal', {
        params: { path: { workspaceId, recordId } },
        body,
      });
      if (!data) throw new Error('The item could not be disposed of');
      return data;
    },
    onSuccess: refresh,
  });
}

/** Ends a linked Obligation, because the user said it has really ended. */
export function useConfirmObligationEnded(recordId: string) {
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshItem();
  return useMutation({
    mutationFn: async (obligationId: string): Promise<RecordView> => {
      const { data } = await api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/disposal/obligations/{obligationId}/ended',
        { params: { path: { workspaceId, recordId, obligationId } } },
      );
      if (!data) throw new Error('The Obligation could not be ended');
      return data;
    },
    onSuccess: refresh,
  });
}
