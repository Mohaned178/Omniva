'use client';

import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { useCreateCapture } from '@/components/capture/capture-queries';
import { UploadRefused, uploadFile } from '@/components/files/file-queries';
import { ButtonLink } from '@/components/ui/button-link';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { APP_HOME_PATH } from '@/lib/routes';

/**
 * Document upload is optional in the first session (spec B25): a file given here waits in the
 * Inbox to be sorted later, so no one is asked for an ID scan before they trust Omniva.
 */
export function DocumentScreen({ onLeave }: { readonly onLeave: () => void }) {
  const t = useTranslations('firstSession.document');
  const workspaceId = useWorkspaceId();
  const createCapture = useCreateCapture();
  const inputId = useId();
  const [addedName, setAddedName] = useState<string | undefined>();
  const [problem, setProblem] = useState<'tooLarge' | 'failed' | undefined>();
  const [isUploading, setIsUploading] = useState(false);

  async function addToInbox(file: File): Promise<void> {
    setProblem(undefined);
    setAddedName(undefined);
    setIsUploading(true);
    try {
      const stored = await uploadFile(workspaceId, file);
      await createCapture.mutateAsync({ fileIds: [stored.id] });
      setAddedName(file.name);
    } catch (error) {
      setProblem(error instanceof UploadRefused && error.isTooLarge ? 'tooLarge' : 'failed');
    } finally {
      setIsUploading(false);
    }
  }

  return (
    <section className="max-w-xl space-y-6">
      <div className="space-y-2">
        <FocusedHeading>{t('heading')}</FocusedHeading>
        <p className="text-muted-foreground">{t('hint')}</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={inputId}>{t('choose')}</Label>
        <Input
          id={inputId}
          type="file"
          disabled={isUploading}
          onChange={(event) => {
            const [file] = Array.from(event.target.files ?? []);
            // So choosing the same file again still counts as a change.
            event.target.value = '';
            if (file !== undefined) void addToInbox(file);
          }}
        />
      </div>
      {isUploading ? (
        <p role="status" className="text-muted-foreground">
          {t('uploading')}
        </p>
      ) : null}
      {addedName === undefined ? null : <p role="status">{t('added', { name: addedName })}</p>}
      {problem ? <FormAlert>{t(`errors.${problem}`)}</FormAlert> : null}
      <ButtonLink href={APP_HOME_PATH} onClick={onLeave}>
        {t('finish')}
      </ButtonLink>
    </section>
  );
}
