import type { TypeDefinition } from '@omniva/schemas';
import { useQueryClient } from '@tanstack/react-query';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import type { ConfirmedLink } from '@/components/links/connection-suggestion-fields';
import { linkKeys, useCreateLink } from '@/components/links/link-queries';
import type { RecordFormOutput } from '@/components/records/record-form-schema';
import { recordKeys } from '@/components/records/record-queries';
import { api } from '@/lib/api';

/** How a Prompt's answer was saved. */
export type PromptSaveOutcome = 'saved' | 'saved-without-links' | 'failed';

interface SaveOptions {
  readonly acknowledgeImplausibleDates: boolean;
  readonly confirmedLinks: readonly ConfirmedLink[];
}

/**
 * Saves a Prompt's answer as a new record, then makes the links the user confirmed. The record
 * is saved by then, so a link that could not be made is reported apart from a failed save: the
 * user is never asked to answer the Prompt twice.
 */
export function useSavePromptRecord(type: TypeDefinition) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const createLink = useCreateLink();

  return async (
    values: RecordFormOutput,
    { acknowledgeImplausibleDates, confirmedLinks }: SaveOptions,
  ): Promise<PromptSaveOutcome> => {
    const { data } = await api.POST('/v1/workspaces/{workspaceId}/records', {
      params: { path: { workspaceId } },
      body: {
        typeKey: type.key,
        title: values.title,
        fields: values.fields,
        reminderRules: [...values.reminderRules],
        // A new record has no cycle to clear, so it names one only when it has one.
        ...(values.recurrence !== undefined &&
          values.recurrence !== null && { recurrence: values.recurrence }),
        acknowledgeImplausibleDates,
      },
    });
    if (!data) return 'failed';
    const made = await Promise.all(
      confirmedLinks.map(({ newRecordIs, relationship, candidateId }) =>
        newRecordIs === 'from'
          ? createLink(data.id, { relationship, toRecordId: candidateId })
          : createLink(candidateId, { relationship, toRecordId: data.id }),
      ),
    );
    // What the next Prompt offers to connect to, and the Overview, must see the new record.
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: linkKeys.all(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: linkKeys.allSuggestions(workspaceId) }),
    ]);
    return made.every(Boolean) ? 'saved' : 'saved-without-links';
  };
}
