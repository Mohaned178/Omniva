'use client';

import type { StoredFile } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { buttonClassName } from '@/components/ui/button-styles';
import { API_URL } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { QueryStatus } from '@/components/records/query-status';
import { UploadRefused, useDownloadLink, useRecordFiles, useUploadFile } from './file-queries';
import { FilePreview } from './file-preview';
import { useFileSizeText } from './use-file-size-text';

/** A record's files: add one, see where its scan stands, preview it and download it. */
export function RecordFiles({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('files');
  const headingId = useId();
  const files = useRecordFiles(recordId);

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <AddFile recordId={recordId} />
      <DocumentPackLink recordId={recordId} />
      {files.data === undefined ? (
        <QueryStatus isError={files.isError} />
      ) : (
        <FileList files={files.data} />
      )}
    </section>
  );
}

/** Saves the record's files, and those of the Documents linked to it, together as one ZIP. */
function DocumentPackLink({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('files');
  const workspaceId = useWorkspaceId();
  return (
    <a
      href={`${API_URL}/v1/workspaces/${workspaceId}/records/${recordId}/files.zip`}
      className={buttonClassName('outline')}
    >
      {t('downloadAll')}
    </a>
  );
}

function AddFile({ recordId }: { readonly recordId: string }) {
  const t = useTranslations('files');
  const inputId = useId();
  const upload = useUploadFile(recordId);
  const refusal = upload.error instanceof UploadRefused ? upload.error : undefined;

  return (
    <div className="space-y-2">
      <Label htmlFor={inputId}>{t('add')}</Label>
      <Input
        id={inputId}
        type="file"
        disabled={upload.isPending}
        onChange={(event) => {
          const [file] = event.target.files ?? [];
          if (file) upload.mutate(file);
          // So choosing the same file again still counts as a change.
          event.target.value = '';
        }}
      />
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
    </div>
  );
}

function FileList({ files }: { readonly files: readonly StoredFile[] }) {
  const t = useTranslations('files');
  const [previewed, setPreviewed] = useState<string | null>(null);
  const link = useDownloadLink();

  if (files.length === 0) return <p className="text-muted-foreground">{t('empty')}</p>;
  return (
    <>
      <ul aria-label={t('listLabel')} className="space-y-3">
        {files.map((file) => (
          <FileRow
            key={file.id}
            file={file}
            isPreviewed={previewed === file.id}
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
    </>
  );
}

function FileRow({
  file,
  isPreviewed,
  onPreview,
  onDownload,
}: {
  readonly file: StoredFile;
  readonly isPreviewed: boolean;
  readonly onPreview: () => void;
  readonly onDownload: () => void;
}) {
  const t = useTranslations('files');
  const sizeText = useFileSizeText();

  return (
    <li className="space-y-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-medium">{file.name}</span>
        <span className="text-muted-foreground">{sizeText(file.sizeBytes)}</span>
        {file.status === 'available' ? (
          <span className="flex gap-2">
            {file.previewType !== null ? (
              <Button
                variant="outline"
                aria-expanded={isPreviewed}
                aria-label={isPreviewed ? undefined : t('previewOf', { name: file.name })}
                onClick={onPreview}
              >
                {isPreviewed ? t('closePreview') : t('preview')}
              </Button>
            ) : null}
            <Button
              variant="outline"
              aria-label={t('downloadOf', { name: file.name })}
              onClick={onDownload}
            >
              {t('download')}
            </Button>
          </span>
        ) : (
          <FileStatusText status={file.status} />
        )}
      </div>
      {isPreviewed ? <FilePreview file={file} /> : null}
    </li>
  );
}

function FileStatusText({ status }: { readonly status: StoredFile['status'] }) {
  const t = useTranslations('files.status');
  if (status === 'infected')
    return (
      <p role="alert" className="text-destructive">
        {t('infected')}
      </p>
    );
  return <span className="text-muted-foreground">{t('scanning')}</span>;
}
