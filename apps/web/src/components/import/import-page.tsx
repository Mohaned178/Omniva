'use client';

import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useTypes } from '@/components/records/record-queries';
import { PageHeader } from '@/components/ui/page-header';
import { QueryStatus } from '@/components/ui/query-status';
import { ImportColumns } from './import-columns';
import { ImportDone } from './import-done';
import { ImportFileCard, NO_TYPE_CHOSEN } from './import-file-card';
import { ImportProblems } from './import-problems';
import { ImportNeedsName, ImportReady } from './import-ready';
import {
  ImportRefused,
  LEAVE_OUT,
  importFormatOf,
  mappingOf,
  usePreviewImport,
  useRunImport,
} from './import-queries';
import { IMPORT_TITLE_CLASS } from './import-styles';

/** Bringing an existing spreadsheet in as one batch: choose, check, then import (spec B26, L136). */
export function ImportPage() {
  const t = useTranslations('spreadsheetImport');
  const types = useTypes();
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

  if (batch !== undefined) return <ImportDone batch={batch} />;

  const hasName = mappingOf(targets) !== null;
  const problem = isFormatWrong
    ? t('errors.format')
    : preview.error instanceof ImportRefused
      ? t(`errors.${preview.error.reason}`)
      : undefined;
  const importError = run.error instanceof ImportRefused ? run.error : undefined;

  return (
    <div className="grid gap-7">
      <PageHeader
        title={t('heading')}
        description={t('intro')}
        titleClassName={IMPORT_TITLE_CLASS}
      />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid min-w-0 gap-6">
          <ImportFileCard
            types={importable}
            typeKey={typeKey}
            onTypeChange={(next) => {
              setTypeKey(next);
              preview.reset();
            }}
            onFileChange={(next) => {
              setFile(next);
              setIsFormatWrong(false);
              preview.reset();
            }}
            canCheck={type !== undefined && file !== undefined}
            isChecking={preview.isPending}
            onCheck={() => void checkFile()}
            problem={problem}
          />
          {type !== undefined && checked !== undefined ? (
            <>
              <ImportColumns
                type={type}
                columns={checked.columns}
                targets={targets}
                onChange={changeColumn}
              />
              {hasName ? <ImportProblems type={type} rows={checked.rows} /> : null}
            </>
          ) : null}
        </div>
        {type !== undefined && checked !== undefined ? (
          hasName ? (
            <ImportReady
              readyCount={checked.readyCount}
              rowCount={checked.rowCount}
              isImporting={run.isPending}
              error={importError === undefined ? undefined : t(`errors.${importError.reason}`)}
              onImport={() => void runImport()}
            />
          ) : (
            <ImportNeedsName />
          )
        ) : null}
      </div>
    </div>
  );
}
