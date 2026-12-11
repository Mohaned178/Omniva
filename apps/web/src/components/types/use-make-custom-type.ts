import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';
import { newRecordPath } from '@/lib/routes';
import { toast } from '@/lib/toast';
import type { CustomTypeFormOutput } from './custom-type-form-schema';

/**
 * Makes the custom type, then opens the form for its first record. Resolves to whether it was
 * made; the API checks the request again, so a refusal is still possible.
 */
export function useMakeCustomType() {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const t = useTranslations('customType');

  return async (values: CustomTypeFormOutput): Promise<boolean> => {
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
    if (!data) return false;
    // The new type is not in the cached list yet, and the next page needs it.
    await queryClient.invalidateQueries({ queryKey: recordKeys.types(workspaceId) });
    toast(t('ready', { name: values.name }));
    router.push(newRecordPath(data.key));
    return true;
  };
}
