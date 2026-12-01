import type {
  EmailDelivery,
  TestNotificationResult,
  UpdateWorkspaceSettingsRequest,
  WorkspaceSettings,
} from '@omniva/schemas';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

const settingsKey = (workspaceId: string) => ['workspace-settings', workspaceId] as const;
const EMAIL_DELIVERY_KEY = ['email-delivery'] as const;

/** The workspace's time zone and quiet hours. */
export function useWorkspaceSettings() {
  const workspaceId = useWorkspaceId();
  return useQuery({
    queryKey: settingsKey(workspaceId),
    queryFn: async (): Promise<WorkspaceSettings> => {
      const { data } = await api.GET('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId } },
      });
      if (!data) throw new Error('The settings could not be loaded');
      return data;
    },
  });
}

/** Saves the time zone and quiet hours, then shows them as saved everywhere. */
export function useSaveWorkspaceSettings() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      mainCurrency,
      ...settings
    }: UpdateWorkspaceSettingsRequest): Promise<WorkspaceSettings> => {
      const { data } = await api.PUT('/v1/workspaces/{workspaceId}/settings', {
        params: { path: { workspaceId } },
        // Named only when chosen, so saving the other settings leaves the currency alone.
        body: { ...settings, ...(mainCurrency !== undefined && { mainCurrency }) },
      });
      if (!data) throw new Error('The settings could not be saved');
      return data;
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(settingsKey(workspaceId), saved);
      // The attention list counts its days in the time zone.
      return queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) });
    },
  });
}

/** Whether Omniva's emails reach the signed-in user. */
export function useEmailDelivery() {
  return useQuery({
    queryKey: EMAIL_DELIVERY_KEY,
    queryFn: async (): Promise<EmailDelivery> => {
      const { data } = await api.GET('/v1/email-delivery');
      if (!data) throw new Error('The email delivery could not be loaded');
      return data;
    },
  });
}

/** Emails the user a test notification now, then refreshes how their email fares. */
export function useSendTestNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (): Promise<TestNotificationResult> => {
      const { data } = await api.POST('/v1/email-delivery/test');
      if (!data) throw new Error('The test notification could not be sent');
      return data;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: EMAIL_DELIVERY_KEY }),
  });
}
