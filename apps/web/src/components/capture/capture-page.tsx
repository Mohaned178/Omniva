'use client';

import type { StoredFile } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { useForm, useWatch } from 'react-hook-form';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { UploadRefused, uploadFile } from '@/components/files/file-queries';
import { useLinkableRecords } from '@/components/links/link-queries';
import { Smartphone } from '@/components/icons';
import { useFileSizeText } from '@/components/files/use-file-size-text';
import { Button } from '@/components/ui/button';
import { buttonClassName } from '@/components/ui/button-styles';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PageHeader } from '@/components/ui/page-header';
import { SectionCard } from '@/components/ui/section-card';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { fileTag } from '@/components/ui/file-tile';
import { INBOX_PATH } from '@/lib/routes';
import { cn } from '@/lib/utils';
import { useCreateCapture } from './capture-queries';
import { SpottedDateOffer } from './spotted-date-offer';
import { useSpottedDate } from './use-spotted-date';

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
  const [uploading, setUploading] = useState<File | undefined>();
  const [isHintOpen, setIsHintOpen] = useState(false);
  const [isEmpty, setIsEmpty] = useState(false);
  const [wasCaptured, setWasCaptured] = useState(false);
  const sizeText = useFileSizeText();
  const isUploading = uploading !== undefined;
  const { register, handleSubmit, reset, control, setValue, setFocus } = useForm<CaptureFormValues>(
    {
      defaultValues: EMPTY_FORM,
    },
  );
  const textId = useId();
  const linkId = useId();
  const dateId = useId();
  const { offeredDay, turnDown } = useSpottedDate(
    useWatch({ control, name: 'text' }),
    useWatch({ control, name: 'dateHint' }) !== '',
  );

  async function addFiles(chosen: FileList | null): Promise<void> {
    setUploadError(undefined);
    try {
      for (const file of Array.from(chosen ?? [])) {
        setUploading(file);
        const uploaded = await uploadFile(workspaceId, file);
        setFiles((current) => [...current, uploaded]);
      }
    } catch (error) {
      setUploadError(error instanceof UploadRefused && error.isTooLarge ? 'tooLarge' : 'failed');
    } finally {
      setUploading(undefined);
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
    setIsHintOpen(false);
    setWasCaptured(true);
  }

  /** Only the user's press fills the date in; the fold opens so they see it there. */
  function fillInOfferedDay(): void {
    if (offeredDay === undefined) return;
    setValue('dateHint', offeredDay);
    flushSync(() => {
      setIsHintOpen(true);
    });
    setFocus('dateHint');
  }

  function turnDownOfferedDay(): void {
    turnDown();
    setFocus('text');
  }

  const fileRows = [
    ...files.map(({ id, name, sizeBytes }) => ({
      key: id,
      name,
      state: t('fileUploaded', { size: sizeText(sizeBytes) }),
    })),
    ...(uploading === undefined
      ? []
      : [{ key: 'uploading', name: uploading.name, state: t('uploading') }]),
  ];

  return (
    <section className="grid gap-7">
      <PageHeader
        title={t('heading')}
        description={
          <>
            <span className="text-secondary md:hidden">{t('introShort')}</span>
            <span className="max-md:hidden">{t('intro')}</span>
          </>
        }
      />
      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <form
          noValidate
          onSubmit={(event) => void handleSubmit(submit)(event)}
          className="border-outline flex w-full max-w-178 flex-col gap-4 md:gap-[18px] md:bg-card md:rounded-[22px] md:border-2 md:p-7 md:shadow-card"
          onChange={() => {
            setWasCaptured(false);
            setIsEmpty(false);
          }}
        >
          {create.isError ? <FormAlert>{t('errors.saveFailed')}</FormAlert> : null}
          <div className="order-2 md:order-1">
            <div className="grid gap-1.5">
              <Label htmlFor={textId}>{t('text')}</Label>
              <Textarea
                id={textId}
                rows={4}
                autoComplete="off"
                className="min-h-35 md:min-h-40"
                {...register('text')}
              />
            </div>
            <SpottedDateOffer
              day={offeredDay}
              onUse={fillInOfferedDay}
              onTurnDown={turnDownOfferedDay}
            />
          </div>
          <div className="order-1 grid gap-4 md:order-2 md:flex md:gap-2.5">
            {/* On a phone the first one opens the camera; elsewhere it picks a picture. */}
            <AttachButton
              label={t('photo')}
              isPrimary
              isDisabled={isUploading}
              accept="image/*"
              capture="environment"
              onChoose={(chosen) => void addFiles(chosen)}
            />
            <AttachButton
              label={t('file')}
              isDisabled={isUploading}
              multiple
              onChoose={(chosen) => void addFiles(chosen)}
            />
          </div>
          {/* Always on the page, so a screen reader hears "Uploading…" when it appears. */}
          <div role="status" className="sr-only">
            {isUploading ? t('uploading') : null}
          </div>
          {uploadError ? (
            <div className="order-3">
              <FormAlert>{t(`errors.${uploadError}`)}</FormAlert>
            </div>
          ) : null}
          {fileRows.length > 0 ? (
            <ul aria-label={t('filesLabel')} className="order-3 grid gap-2">
              {fileRows.map(({ key, name, state }) => (
                <li
                  key={key}
                  className="bg-paper-raised border-border flex items-center gap-3 rounded-md border-2 px-3.5 py-2.5"
                >
                  <span
                    aria-hidden="true"
                    className="bg-area-home-tint border-outline text-eyebrow flex h-11 w-9 shrink-0 items-end justify-center rounded-[6px] border-[1.5px] pb-1 font-extrabold"
                  >
                    {fileTag(name)}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="text-label truncate font-bold">{name}</span>
                    <span className="text-secondary text-muted-foreground">{state}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          <details
            open={isHintOpen}
            onToggle={(event) => {
              setIsHintOpen(event.currentTarget.open);
            }}
            className="group order-4 ps-1.5"
          >
            <summary className="text-primary-text text-label -my-2 flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-bold [&::-webkit-details-marker]:hidden">
              <span aria-hidden="true" className="group-open:hidden">
                ▸
              </span>
              <span aria-hidden="true" className="hidden group-open:inline">
                ▾
              </span>
              {t('hint')}
            </summary>
            <div className="grid gap-3 pt-3">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="grid gap-1.5">
                  <Label htmlFor={linkId}>{t('linkTo')}</Label>
                  <Select id={linkId} {...register('hintRecordId')}>
                    <option value="">{t('linkToNothing')}</option>
                    {(records.data ?? []).map(({ id, title }) => (
                      <option key={id} value={id}>
                        {title}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor={dateId}>{t('date')}</Label>
                  <Input id={dateId} type="date" {...register('dateHint')} />
                </div>
              </div>
              <p className="text-secondary text-muted-foreground">{t('dateHelp')}</p>
            </div>
          </details>
          {isEmpty ? (
            <div className="order-5">
              <FormAlert>{t('errors.empty')}</FormAlert>
            </div>
          ) : null}
          <Button
            type="submit"
            className="order-6 w-full"
            disabled={create.isPending || isUploading}
          >
            {create.isPending ? t('saving') : t('save')}
          </Button>
        </form>
        <aside className="grid w-full xl:w-90 xl:shrink-0">
          {/* Always on the page, so a screen reader hears the line when it appears. */}
          <div role="status">
            {wasCaptured ? (
              <div className="bg-success-tint border-outline mb-6 w-fit shadow-row rounded-[14px] border-2 p-3.5 md:shadow-card md:rounded-[22px] md:p-5">
                <p className="text-success text-label font-bold">
                  <span aria-hidden="true">✓ </span>
                  {t('captured')}
                </p>
                <Link
                  href={INBOX_PATH}
                  className="text-primary-text text-label inline-flex min-h-11 items-center font-bold underline underline-offset-2"
                >
                  {t('openInbox')}
                </Link>
              </div>
            ) : null}
          </div>
          <SectionCard
            title={t('phoneTitle')}
            icon={Smartphone}
            className="bg-paper-raised max-md:hidden"
          >
            <p className="text-body text-muted-foreground">{t('phoneBody')}</p>
          </SectionCard>
        </aside>
      </div>
    </section>
  );
}

/** A file picker dressed as a button: the label is the button, the input behind it stays focusable. */
function AttachButton({
  label,
  isPrimary = false,
  isDisabled,
  onChoose,
  ...input
}: {
  readonly label: ReactNode;
  readonly isPrimary?: boolean;
  readonly isDisabled: boolean;
  readonly onChoose: (chosen: FileList | null) => void;
  readonly accept?: string;
  readonly capture?: 'environment';
  readonly multiple?: boolean;
}) {
  return (
    <label
      className={buttonClassName(
        'outline',
        cn(
          'has-focus-visible:outline-outline cursor-pointer has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-disabled:cursor-not-allowed has-disabled:opacity-60',
          isPrimary &&
            'bg-primary text-primary-foreground hover:bg-primary-deep md:bg-card md:text-foreground md:hover:bg-muted',
        ),
      )}
    >
      {label}
      <input
        type="file"
        className="sr-only"
        disabled={isDisabled}
        onChange={(event) => {
          onChoose(event.target.files);
          // So choosing the same file again still counts as a change.
          event.target.value = '';
        }}
        {...input}
      />
    </label>
  );
}
