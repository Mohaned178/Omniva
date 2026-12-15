import type { RecordView, TypeDefinition } from '@omniva/schemas';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { captureKeys } from '@/components/capture/capture-queries';
import { fileKeys, uploadFile } from '@/components/files/file-queries';
import type { ConfirmedLink } from '@/components/links/connection-suggestion-fields';
import { useCreateLink } from '@/components/links/link-queries';
import { api } from '@/lib/api';
import { recordPath, recordPathWithUnmadeLinks } from '@/lib/routes';
import { toast } from '@/lib/toast';
import type { RecordFormOutput } from './record-form-schema';
import { recordKeys } from './record-queries';

interface SaveOptions {
  readonly acknowledgeImplausibleDates: boolean;
  readonly confirmedLinks: readonly ConfirmedLink[];
  /** The files chosen in the drop, attached to the record once it is saved. */
  readonly files: readonly File[];
}

/**
 * Saves the form's record, then shows it. Resolves to whether it saved; the API checks the
 * fields against the Type again, so a refusal is still possible. A new record sorts the Capture
 * when there is one, which then leaves the Inbox with its files on the record.
 */
export function useSaveRecord(
  type: TypeDefinition,
  record: RecordView | undefined,
  captureId: string | undefined,
) {
  const workspaceId = useWorkspaceId();
  const queryClient = useQueryClient();
  const router = useRouter();
  const createLink = useCreateLink();
  const t = useTranslations('records.form.drop');

  return async (
    values: RecordFormOutput,
    { acknowledgeImplausibleDates, confirmedLinks, files }: SaveOptions,
  ): Promise<boolean> => {
    // A new record names a cycle only when it has one, as it has none to clear; sorting a Capture
    // keeps it too.
    const newRecurrence =
      values.recurrence !== undefined && values.recurrence !== null
        ? { recurrence: values.recurrence }
        : {};
    const { data } = record
      ? await api.PATCH('/v1/workspaces/{workspaceId}/records/{recordId}', {
          params: { path: { workspaceId, recordId: record.id } },
          body: {
            title: values.title,
            fields: values.fields,
            tags: values.tags,
            customFields: values.customFields,
            reminderRules: [...values.reminderRules],
            ...(values.recurrence !== undefined && { recurrence: values.recurrence }),
            acknowledgeImplausibleDates,
          },
        })
      : captureId !== undefined
        ? await api.POST('/v1/workspaces/{workspaceId}/captures/{captureId}/sort', {
            params: { path: { workspaceId, captureId } },
            body: {
              typeKey: type.key,
              title: values.title,
              fields: values.fields,
              tags: values.tags,
              customFields: values.customFields,
              reminderRules: [...values.reminderRules],
              ...newRecurrence,
              acknowledgeImplausibleDates,
            },
          })
        : await api.POST('/v1/workspaces/{workspaceId}/records', {
            params: { path: { workspaceId } },
            body: {
              typeKey: type.key,
              title: values.title,
              fields: values.fields,
              tags: values.tags,
              customFields: values.customFields,
              reminderRules: [...values.reminderRules],
              ...newRecurrence,
              acknowledgeImplausibleDates,
            },
          });
    if (!data) return false;
    // The record is saved by now, so the user goes to its page whatever happens to the links
    // and files they added; one that was not made is said there or in a message, where they can
    // add it again.
    const made = await Promise.all(
      confirmedLinks.map(({ newRecordIs, relationship, candidateId }) =>
        newRecordIs === 'from'
          ? createLink(data.id, { relationship, toRecordId: candidateId })
          : createLink(candidateId, { relationship, toRecordId: data.id }),
      ),
    );
    const attached = await Promise.all(
      files.map((file) =>
        uploadFile(workspaceId, file, data.id).then(
          () => true,
          () => false,
        ),
      ),
    );
    const unattached = attached.filter((isAttached) => !isAttached).length;
    if (unattached > 0) toast(t('attachFailed', { count: unattached }));
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: recordKeys.all(workspaceId) }),
      queryClient.invalidateQueries({ queryKey: fileKeys.ofRecord(workspaceId, data.id) }),
      // A sorted capture has left the Inbox. Only the list is read again: the page is still
      // showing the capture just sorted, and asking for it now would only be answered with a 404.
      queryClient.invalidateQueries({ queryKey: captureKeys.inbox(workspaceId) }),
    ]);
    router.push(made.every(Boolean) ? recordPath(data.id) : recordPathWithUnmadeLinks(data.id));
    return true;
  };
}
