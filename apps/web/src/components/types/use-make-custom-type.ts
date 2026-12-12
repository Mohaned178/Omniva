import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';
import { newRecordPath } from '@/lib/routes';
import { toast } from '@/lib/toast';
import type { CustomTypeFormOutput } from './custom-type-form-schema';

/**
 * Makes the custom type, then opens the form for its first record. The API checks the request
 * again, so a refusal is still possible and shows as the mutation's error.
 */
export function useMakeCustomType() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations('customType');

  return useMutation({
    mutationFn: async (values: CustomTypeFormOutput): Promise<{ key: string; name: string }> => {
      const { data } = await api.POST('/v1/workspaces/{workspaceId}/types', {
        params: { path: { workspaceId } },
        body: {
          ...values,
          fields: values.fields.map(({ label, kind, isKeyDate, reminderDaysBefore }) => ({
            label,
            kind,
            ...(isKeyDate !== undefined && { isKeyDate }),
            ...(reminderDaysBefore !== undefined && { reminderDaysBefore }),
          })),
        },
      });
      if (!data) throw new Error('The custom type could not be made');
      return { key: data.key, name: values.name };
    },
    onSuccess: async ({ key, name }) => {
      // The new type is not in the cached list yet, and the next page needs it.
      await queryClient.invalidateQueries({ queryKey: recordKeys.types(workspaceId) });
      toast(t('ready', { name }));
      router.push(newRecordPath(key));
    },
  });
}
