'use client';

import type { ImportBatch, ImportPreview, TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState } from 'react';
import { QueryStatus } from '@/components/records/query-status';
import { useTypes } from '@/components/records/record-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { FocusedHeading } from '@/components/ui/focused-heading';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { ACTIVITY_PATH, APP_HOME_PATH } from '@/lib/routes';
import { ImportColumns } from './import-columns';
import { ImportProblems } from './import-problems';
import {
  IMPORT_FILE_ACCEPT,
  ImportRefused,
  LEAVE_OUT,
  importFormatOf,
  mappingOf,
  usePreviewImport,
  useRunImport,
} from './import-queries';

/** The choice in the list of Types before one is chosen. */
const NO_TYPE_CHOSEN = '';

/** Bringing an existing spreadsheet in as one batch: choose, check, then import (spec B26, L136). */
export function ImportPage() {
  const t = useTranslations('spreadsheetImport');
  const types = useTypes();
  const wording = useTypeWording();
  const typeId = useId();
  const fileId = useId();
  const preview = usePreviewImport();
  const run = useRunImport();
  const [typeKey, setTypeKey] = useState(NO_TYPE_CHOSEN);
  const [file, setFile] = useState<File | undefined>();
  const [isFormatWrong, setIsFormatWrong] = useState(false);
  const [targets, setTargets] = useState<readonly string[]>([]);
  // One attempt has one key, so sending it twice, by a double click or a retry, imports once.
  const [attemptKey, setAttemptKey] = useState(() => crypto.randomUUID());

  if (types.data === undefined) return <QueryStatus isError={types.isError} />;
  const importable = types.data.filter(({ isMadeByOmniva }) => isMadeByOmniva !== true);
  const type = importable.find(({ key }) => key === typeKey);
  const format = file === undefined ? undefined : importFormatOf(file.name);
  const request =
    type !== undefined && file !== undefined && format !== undefined
      ? { file, typeKey: type.key, format }
      : undefined;
  const checked = preview.data;
  const batch = run.data;

  /** Checks the file the first time, with the columns Omniva matches from its headings. */
  async function checkFile(): Promise<void> {
    if (request === undefined) {
      setIsFormatWrong(file !== undefined);
      return;
    }
    setIsFormatWrong(false);
    setAttemptKey(crypto.randomUUID());
    const result = await preview.mutateAsync({ request, mapping: null }).catch(() => undefined);
    if (result === undefined) return;
    setTargets(result.columns.map(({ suggestedTarget }) => suggestedTarget ?? LEAVE_OUT));
  }

  /** Checks the file again with the columns the user chose. */
  async function checkWithColumns(chosen: readonly string[]): Promise<void> {
    const mapping = mappingOf(chosen);
    // Without a column for the name there is nothing to check yet: the user chooses one first.
    if (request === undefined || mapping === null) return;
    setAttemptKey(crypto.randomUUID());
    await preview.mutateAsync({ request, mapping }).catch(() => undefined);
  }

  function changeColumn(columnIndex: number, target: string): void {
    const next = targets.map((current, index) => (index === columnIndex ? target : current));
    setTargets(next);
    void checkWithColumns(next);
  }

  async function runImport(): Promise<void> {
    const mapping = mappingOf(targets);
    if (request === undefined || mapping === null) return;
    await run.mutateAsync({ request, mapping, idempotencyKey: attemptKey }).catch(() => undefined);
  }

  if (batch !== undefined) return <Imported batch={batch} />;

  const mapping = mappingOf(targets);
  return (
    <section className="max-w-xl space-y-8">
      <div className="space-y-2">
        <FocusedHeading>{t('heading')}</FocusedHeading>
        <p className="text-muted-foreground">{t('intro')}</p>
      </div>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void checkFile();
        }}
        className="space-y-5"
      >
        <div className="space-y-1.5">
          <Label htmlFor={typeId}>{t('type')}</Label>
          <Select
            id={typeId}
            value={typeKey}
            onChange={(event) => {
              setTypeKey(event.target.value);
              preview.reset();
            }}
          >
            <option value={NO_TYPE_CHOSEN}>{t('chooseType')}</option>
            {importable.map(({ key }) => (
              <option key={key} value={key}>
                {wording.typeName(key)}
              </option>
            ))}
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={fileId}>{t('file')}</Label>
          <Input
            id={fileId}
            type="file"
            accept={IMPORT_FILE_ACCEPT}
            onChange={(event) => {
              setFile(event.target.files?.[0]);
              setIsFormatWrong(false);
              preview.reset();
            }}
          />
          <p className="text-muted-foreground text-sm">{t('fileHint')}</p>
        </div>
        {isFormatWrong ? <FormAlert>{t('errors.format')}</FormAlert> : null}
        {preview.error instanceof ImportRefused ? (
          <FormAlert>{t(`errors.${preview.error.reason}`)}</FormAlert>
        ) : null}
        <Button
          type="submit"
          disabled={type === undefined || file === undefined || preview.isPending}
        >
          {preview.isPending ? t('checking') : t('check')}
        </Button>
      </form>
      {type !== undefined && checked !== undefined ? (
        <Checked
          type={type}
          preview={checked}
          targets={targets}
          onColumnChange={changeColumn}
          onImport={() => void runImport()}
          isImporting={run.isPending}
          hasName={mapping !== null}
          error={run.error instanceof ImportRefused ? run.error : undefined}
        />
      ) : null}
    </section>
  );
}

interface CheckedProps {
  readonly type: TypeDefinition;
  readonly preview: ImportPreview;
  readonly targets: readonly string[];
  readonly onColumnChange: (columnIndex: number, target: string) => void;
  readonly onImport: () => void;
  readonly isImporting: boolean;
  /** Whether a column is chosen for the name, which every record needs. */
  readonly hasName: boolean;
  readonly error: ImportRefused | undefined;
}

/** What the file would do, so the user decides before anything is saved. */
function Checked({
  type,
  preview,
  targets,
  onColumnChange,
  onImport,
  isImporting,
  hasName,
  error,
}: CheckedProps) {
  const t = useTranslations('spreadsheetImport');
  return (
    <div className="space-y-6">
      <ImportColumns
        type={type}
        columns={preview.columns}
        targets={targets}
        onChange={onColumnChange}
      />
      {hasName ? (
        <>
          <p role="status">
            {t('summary', { ready: preview.readyCount, total: preview.rowCount })}
          </p>
          <ImportProblems type={type} rows={preview.rows} />
          {error ? <FormAlert>{t(`errors.${error.reason}`)}</FormAlert> : null}
          <Button onClick={onImport} disabled={preview.readyCount === 0 || isImporting}>
            {isImporting ? t('importing') : t('import', { count: preview.readyCount })}
          </Button>
        </>
      ) : (
        <p role="alert">{t('needsName')}</p>
      )}
    </div>
  );
}

/** What an import did, and where to see it and take it back. */
function Imported({ batch }: { readonly batch: ImportBatch }) {
  const t = useTranslations('spreadsheetImport.done');
  return (
    <section className="max-w-xl space-y-4">
      <FocusedHeading>{t('heading')}</FocusedHeading>
      <p role="status">{t('imported', { count: batch.recordCount })}</p>
      {batch.skippedCount > 0 ? (
        <p className="text-muted-foreground">{t('skipped', { count: batch.skippedCount })}</p>
      ) : null}
      <p className="text-muted-foreground">
        {t('undoHint')}{' '}
        <Link href={ACTIVITY_PATH} className="underline">
          {t('activity')}
        </Link>
      </p>
      <ButtonLink href={APP_HOME_PATH}>{t('overview')}</ButtonLink>
    </section>
  );
}
