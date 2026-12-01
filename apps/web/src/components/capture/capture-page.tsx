'use client';

import type { StoredFile } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { UploadRefused, uploadFile } from '@/components/files/file-queries';
import { useLinkableRecords } from '@/components/links/link-queries';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { INBOX_PATH } from '@/lib/routes';
import { useCreateCapture } from './capture-queries';

interface CaptureFormValues {
  text: string;
  hintRecordId: string;
  dateHint: string;
}

const EMPTY_FORM: CaptureFormValues = { text: '', hintRecordId: '', dateHint: '' };

/**
 * Quick add (spec F65–F68): text, a photo from the phone's camera or a file, with an optional
 * "link to…" and "is there a date?". Anything not sorted right away waits in the Inbox.
 */
export function CapturePage() {
  const t = useTranslations('capture');
  const workspaceId = useWorkspaceId();
  const create = useCreateCapture();
  const records = useLinkableRecords();
  const [files, setFiles] = useState<readonly StoredFile[]>([]);
  const [uploadError, setUploadError] = useState<'tooLarge' | 'failed' | undefined>();
  const [isUploading, setIsUploading] = useState(false);
  const [isEmpty, setIsEmpty] = useState(false);
  const [wasCaptured, setWasCaptured] = useState(false);
  const { register, handleSubmit, reset } = useForm<CaptureFormValues>({
    defaultValues: EMPTY_FORM,
  });
  const textId = useId();
  const linkId = useId();
  const dateId = useId();
  const cameraId = useId();
  const fileId = useId();

  async function addFiles(chosen: FileList | null): Promise<void> {
    setUploadError(undefined);
    setIsUploading(true);
    try {
      for (const file of Array.from(chosen ?? [])) {
        const uploaded = await uploadFile(workspaceId, file);
        setFiles((current) => [...current, uploaded]);
      }
    } catch (error) {
      setUploadError(error instanceof UploadRefused && error.isTooLarge ? 'tooLarge' : 'failed');
    } finally {
      setIsUploading(false);
    }
  }

  async function submit(values: CaptureFormValues): Promise<void> {
    const text = values.text.trim();
    setIsEmpty(text === '' && files.length === 0);
    if (text === '' && files.length === 0) return;
    await create.mutateAsync({
      ...(text !== '' && { text }),
      ...(files.length > 0 && { fileIds: files.map(({ id }) => id) }),
      ...(values.hintRecordId !== '' && { hintRecordId: values.hintRecordId }),
      ...(values.dateHint !== '' && { dateHint: values.dateHint }),
    });
    reset(EMPTY_FORM);
    setFiles([]);
    setWasCaptured(true);
  }

  return (
    <section className="space-y-6">
      <h1 className="text-3xl font-semibold">{t('heading')}</h1>
      <p className="text-muted-foreground">{t('intro')}</p>
      {wasCaptured ? (
        <p role="status" className="space-x-3">
          <span>{t('captured')}</span>
          <Link href={INBOX_PATH} className="underline">
            {t('openInbox')}
          </Link>
        </p>
      ) : null}
      <form
        noValidate
        onSubmit={(event) => void handleSubmit(submit)(event)}
        className="max-w-xl space-y-5"
        onChange={() => {
          setWasCaptured(false);
          setIsEmpty(false);
        }}
      >
        {create.isError ? <FormAlert>{t('errors.saveFailed')}</FormAlert> : null}
        <div className="space-y-1.5">
          <Label htmlFor={textId}>{t('text')}</Label>
          <textarea
            id={textId}
            rows={4}
            autoComplete="off"
            className="bg-background w-full rounded-md border px-3 py-2 text-base"
            {...register('text')}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor={cameraId}>{t('photo')}</Label>
            {/* On a phone this opens the camera; elsewhere it picks a picture. */}
            <Input
              id={cameraId}
              type="file"
              accept="image/*"
              capture="environment"
              disabled={isUploading}
              onChange={(event) => {
                void addFiles(event.target.files);
                // So choosing the same file again still counts as a change.
                event.target.value = '';
              }}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor={fileId}>{t('file')}</Label>
            <Input
              id={fileId}
              type="file"
              multiple
              disabled={isUploading}
              onChange={(event) => {
                void addFiles(event.target.files);
                event.target.value = '';
              }}
            />
          </div>
        </div>
        {isUploading ? (
          <p role="status" className="text-muted-foreground">
            {t('uploading')}
          </p>
        ) : null}
        {uploadError ? <FormAlert>{t(`errors.${uploadError}`)}</FormAlert> : null}
        {files.length > 0 ? (
          <ul aria-label={t('filesLabel')} className="space-y-1">
            {files.map(({ id, name }) => (
              <li key={id}>{name}</li>
            ))}
          </ul>
        ) : null}
        <div className="space-y-1.5">
          <Label htmlFor={linkId}>{t('linkTo')}</Label>
          <select
            id={linkId}
            className="bg-background w-full rounded-md border px-3 py-2 text-base"
            {...register('hintRecordId')}
          >
            <option value="">{t('linkToNothing')}</option>
            {(records.data ?? []).map(({ id, title }) => (
              <option key={id} value={id}>
                {title}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={dateId}>{t('date')}</Label>
          <Input id={dateId} type="date" {...register('dateHint')} />
          <p className="text-muted-foreground text-sm">{t('dateHelp')}</p>
        </div>
        {isEmpty ? <FormAlert>{t('errors.empty')}</FormAlert> : null}
        <Button
          type="submit"
          className="w-full sm:w-auto"
          disabled={create.isPending || isUploading}
        >
          {create.isPending ? t('saving') : t('save')}
        </Button>
      </form>
    </section>
  );
}
