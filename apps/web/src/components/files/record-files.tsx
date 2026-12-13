'use client';

import { canBeCoverPhoto, type StoredFile } from '@omniva/schemas';
import { Download, Eye, EyeOff, File as FileIcon } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { useRecord } from '@/components/records/record-queries';
import { FileTile } from '@/components/ui/file-tile';
import { FormAlert } from '@/components/ui/form-alert';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { API_URL } from '@/lib/api';
import {
  UploadRefused,
  useChangeCoverPhoto,
  useDownloadLink,
  useRecordFiles,
  useUploadFile,
} from './file-queries';
import { FilePreview } from './file-preview';
import { useFileSizeText } from './use-file-size-text';

/** The id the Jump to chips lead to. */
export const FILES_ID = 'record-files';

/** The address of the ZIP of a record's files, and those of the Documents and parts that go with it. */
export function useFilesZipUrl(recordId: string): string {
  const workspaceId = useWorkspaceId();
  return `${API_URL}/v1/workspaces/${workspaceId}/records/${recordId}/files.zip`;
}

const TEXT_ACTION =
  'text-primary-text text-label underline underline-offset-2 inline-flex min-h-11 items-center';

/**
 * A record's files (Figma "Card: Files"): add one, see where its scan stands, preview, download,
 * and choose an image as the record's header picture (GLOSSARY.md, Cover photo).
 */
export function RecordFiles({
  recordId,
  isTrip = false,
}: {
  readonly recordId: string;
  /** The record is a Trip, whose pack is its "trip documents". */
  readonly isTrip?: boolean;
}) {
  const t = useTranslations('files');
  const files = useRecordFiles(recordId);
  const upload = useUploadFile(recordId);
  const refusal = upload.error instanceof UploadRefused ? upload.error : undefined;

  return (
    <SectionCard
      id={FILES_ID}
      title={t('heading')}
      icon={FileIcon}
      className="scroll-mt-6 gap-2.5"
      action={
        <AddFile
          isUploading={upload.isPending}
          onFile={(file) => {
            upload.mutate(file);
          }}
        />
      }
    >
      {upload.isPending ? (
        <p role="status" className="text-muted-foreground">
          {t('uploading')}
        </p>
      ) : null}
      {upload.isError ? (
        <FormAlert>
          {refusal?.isTooLarge === true ? t('errors.tooLarge') : t('errors.uploadFailed')}
        </FormAlert>
      ) : null}
      {files.data === undefined ? (
        <QueryStatus isError={files.isError} />
      ) : (
        <FileList recordId={recordId} files={files.data} />
      )}
      <DocumentPackLink recordId={recordId} isTrip={isTrip} />
    </SectionCard>
  );
}

/**
 * Saves the record's files, and those of the Documents linked to it, together as one ZIP; for a
 * Trip, those of what is part of it (its bookings) too.
 */
function DocumentPackLink({
  recordId,
  isTrip,
}: {
  readonly recordId: string;
  readonly isTrip: boolean;
}) {
  const t = useTranslations('files');
  const tTrip = useTranslations('trips.files');
  const href = useFilesZipUrl(recordId);
  return (
    <a
      href={href}
      {...(!isTrip && { 'aria-label': t('downloadAll') })}
      className={`${TEXT_ACTION} self-start print:hidden`}
    >
      {isTrip ? tTrip('download') : t('downloadAllShort')}
    </a>
  );
}

/** "Add file": the label is the visible control, and the file input inside it takes the pick. */
function AddFile({
  isUploading,
  onFile,
}: {
  readonly isUploading: boolean;
  readonly onFile: (file: File) => void;
}) {
  const t = useTranslations('files');
  return (
    <label className="text-primary-text text-label cursor-pointer underline print:hidden underline-offset-2 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-outline">
      {t('add')}
      <input
        type="file"
        className="sr-only"
        disabled={isUploading}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          if (file) onFile(file);
          // So choosing the same file again still counts as a change.
          event.target.value = '';
        }}
      />
    </label>
  );
}

function FileList({
  recordId,
  files,
}: {
  readonly recordId: string;
  readonly files: readonly StoredFile[];
}) {
  const t = useTranslations('files');
  const [previewed, setPreviewed] = useState<string | null>(null);
  const link = useDownloadLink();
  const coverFileId = useRecord(recordId).data?.coverFileId ?? null;
  const changeCover = useChangeCoverPhoto(recordId);

  if (files.length === 0) return <p className="text-muted-foreground">{t('empty')}</p>;
  return (
    <>
      <ul aria-label={t('listLabel')} className="grid grid-cols-1 gap-2.5">
        {files.map((file) => (
          <FileRow
            key={file.id}
            file={file}
            isPreviewed={previewed === file.id}
            isCover={coverFileId === file.id}
            isChangingCover={changeCover.isPending}
            onChooseCover={() => {
              changeCover.mutate(file.id);
            }}
            onRemoveCover={() => {
              changeCover.mutate(null);
            }}
            onPreview={() => {
              setPreviewed(previewed === file.id ? null : file.id);
            }}
            onDownload={() => {
              link.mutate(file.id, {
                onSuccess: ({ url }) => {
                  window.location.assign(url);
                },
              });
            }}
          />
        ))}
      </ul>
      {link.isError ? <FormAlert>{t('errors.linkFailed')}</FormAlert> : null}
      {changeCover.isError ? <FormAlert>{t('errors.coverFailed')}</FormAlert> : null}
    </>
  );
}

const ICON_BUTTON =
  'text-foreground hover:bg-muted -my-1.5 inline-flex size-11 items-center justify-center rounded-full';

function FileRow({
  file,
  isPreviewed,
  isCover,
  isChangingCover,
  onChooseCover,
  onRemoveCover,
  onPreview,
  onDownload,
}: {
  readonly file: StoredFile;
  readonly isPreviewed: boolean;
  /** The file is the record's header picture now. */
  readonly isCover: boolean;
  readonly isChangingCover: boolean;
  /** Makes the file the record's header picture. */
  readonly onChooseCover: () => void;
  /** Takes the header picture away; the file stays attached. */
  readonly onRemoveCover: () => void;
  readonly onPreview: () => void;
  readonly onDownload: () => void;
}) {
  const t = useTranslations('files');
  const sizeText = useFileSizeText();

  return (
    <li className="grid grid-cols-1 gap-2">
      <FileTile
        name={file.name}
        sizeText={sizeText(file.sizeBytes)}
        status={file.status}
        words={{
          scanning: t('status.scanning'),
          scannedSafe: t('status.scannedSafe').toLocaleLowerCase(),
          rejected: t('status.infected'),
        }}
        actions={
          file.status === 'available' ? (
            <>
              {file.previewType !== null ? (
                <button
                  type="button"
                  aria-expanded={isPreviewed}
                  aria-label={isPreviewed ? t('closePreview') : t('previewOf', { name: file.name })}
                  className={ICON_BUTTON}
                  onClick={onPreview}
                >
                  {isPreviewed ? (
                    <EyeOff aria-hidden="true" size={18} />
                  ) : (
                    <Eye aria-hidden="true" size={18} />
                  )}
                </button>
              ) : null}
              <button
                type="button"
                aria-label={t('downloadOf', { name: file.name })}
                className={ICON_BUTTON}
                onClick={onDownload}
              >
                <Download aria-hidden="true" size={18} />
              </button>
            </>
          ) : undefined
        }
      />
      {canBeCoverPhoto(file) ? (
        <button
          type="button"
          aria-label={
            isCover
              ? t('removeCoverOf', { name: file.name })
              : t('useAsCoverOf', { name: file.name })
          }
          className={`${TEXT_ACTION} self-start justify-self-start`}
          disabled={isChangingCover}
          onClick={isCover ? onRemoveCover : onChooseCover}
        >
          {isCover ? t('removeCover') : t('useAsCover')}
        </button>
      ) : null}
      {isPreviewed ? <FilePreview file={file} /> : null}
    </li>
  );
}
