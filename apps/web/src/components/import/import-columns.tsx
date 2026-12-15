'use client';

import {
  CYCLE_TARGET,
  TITLE_TARGET,
  hasImportableCycle,
  type ImportColumn,
  type TypeDefinition,
} from '@omniva/schemas';
import { Upload } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Label } from '@/components/ui/label';
import { SectionCard } from '@/components/ui/section-card';
import { Select } from '@/components/ui/select';
import { LEAVE_OUT } from './import-queries';

interface ImportColumnsProps {
  readonly type: TypeDefinition;
  readonly columns: readonly ImportColumn[];
  /** What each column fills in: the title, a field's key, or `LEAVE_OUT`. */
  readonly targets: readonly string[];
  readonly onChange: (columnIndex: number, target: string) => void;
}

/**
 * Step 2, which column fills what (spec L136): Omniva's suggestion from the headings is the
 * starting choice, and the user can change any of them. A part of the record fills from one
 * column only. A column's label and its choice share a row when the card is wide enough.
 */
export function ImportColumns({ type, columns, targets, onChange }: ImportColumnsProps) {
  const t = useTranslations('spreadsheetImport.columns');
  const wording = useTypeWording();
  const options = [
    { value: TITLE_TARGET, label: t('title') },
    ...(hasImportableCycle(type) ? [{ value: CYCLE_TARGET, label: t('cycle') }] : []),
    ...type.fields.map(({ key }) => ({ value: key, label: wording.fieldLabel(type.key, key) })),
  ];

  return (
    <SectionCard
      title={t('heading')}
      icon={Upload}
      description={t('hint')}
      className="gap-2.5 p-5 md:p-6"
    >
      <ul className="@container grid gap-2.5">
        {columns.map(({ index, heading }) => {
          const id = `import-column-${String(index)}`;
          return (
            <li
              key={index}
              className="grid gap-1.5 @[34rem]:grid-cols-[minmax(0,260px)_minmax(0,1fr)] @[34rem]:items-center @[34rem]:gap-3"
            >
              <Label htmlFor={id}>{t('fills', { heading })}</Label>
              <Select
                id={id}
                value={targets[index] ?? LEAVE_OUT}
                className={
                  (targets[index] ?? LEAVE_OUT) === LEAVE_OUT ? 'text-faint-foreground' : ''
                }
                onChange={(event) => {
                  onChange(index, event.target.value);
                }}
              >
                <option value={LEAVE_OUT}>{t('leaveOut')}</option>
                {options.map(({ value, label }) => (
                  <option
                    key={value}
                    value={value}
                    disabled={targets.some((target, other) => other !== index && target === value)}
                  >
                    {label}
                  </option>
                ))}
              </Select>
            </li>
          );
        })}
      </ul>
    </SectionCard>
  );
}
