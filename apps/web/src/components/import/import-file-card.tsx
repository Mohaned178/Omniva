'use client';

import type { TypeDefinition } from '@omniva/schemas';
import { File as FileIcon } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId, type SyntheticEvent } from 'react';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SectionCard } from '@/components/ui/section-card';
import { Select } from '@/components/ui/select';
import { IMPORT_FILE_ACCEPT } from './import-queries';

/** The choice in the list of Types before one is chosen. */
export const NO_TYPE_CHOSEN = '';

interface ImportFileCardProps {
  /** The Types a spreadsheet can be brought in as. */
  readonly types: readonly TypeDefinition[];
  readonly typeKey: string;
  readonly onTypeChange: (typeKey: string) => void;
  readonly onFileChange: (file: File | undefined) => void;
  /** Whether the check can start: a kind of record and a file are chosen. */
  readonly canCheck: boolean;
  readonly isChecking: boolean;
  readonly onCheck: () => void;
  /** The message for what is wrong with the chosen file or its check, already translated. */
  readonly problem: string | undefined;
}

/** Step 1: which kind of record the spreadsheet holds, and the file itself (spec B26). */
export function ImportFileCard({
  types,
  typeKey,
  onTypeChange,
  onFileChange,
  canCheck,
  isChecking,
  onCheck,
  problem,
}: ImportFileCardProps) {
  const t = useTranslations('spreadsheetImport');
  const wording = useTypeWording();
  const typeId = useId();
  const fileId = useId();

  function submit(event: SyntheticEvent): void {
    event.preventDefault();
    onCheck();
  }

  return (
    <SectionCard title={t('steps.choose')} icon={FileIcon} className="gap-3.5 p-5 md:p-6">
      <form noValidate onSubmit={submit} className="grid gap-3.5">
        <div className="space-y-1.5">
          <Label htmlFor={typeId}>{t('type')}</Label>
          <Select
            id={typeId}
            value={typeKey}
            className={typeKey === NO_TYPE_CHOSEN ? 'text-faint-foreground' : ''}
            onChange={(event) => {
              onTypeChange(event.target.value);
            }}
          >
            <option value={NO_TYPE_CHOSEN}>{t('chooseType')}</option>
            {types.map(({ key }) => (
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
              onFileChange(event.target.files?.[0]);
            }}
          />
        </div>
        <p className="text-secondary text-muted-foreground">{t('fileHint')}</p>
        {problem === undefined ? null : <FormAlert>{problem}</FormAlert>}
        <Button
          type="submit"
          variant="outline"
          className="justify-self-start"
          disabled={!canCheck || isChecking}
        >
          {isChecking ? t('checking') : t('check')}
        </Button>
      </form>
    </SectionCard>
  );
}
