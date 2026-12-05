'use client';

import { TITLE_TARGET, type ImportColumn, type TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';

/** The value of a column's choice that leaves it out of the import. */
export const LEAVE_OUT = '';

interface ImportColumnsProps {
  readonly type: TypeDefinition;
  readonly columns: readonly ImportColumn[];
  /** What each column fills in: the title, a field's key, or `LEAVE_OUT`. */
  readonly targets: readonly string[];
  readonly onChange: (columnIndex: number, target: string) => void;
}

/**
 * Which column fills what (spec L136): Omniva's suggestion from the headings is the starting
 * choice, and the user can change any of them. A part of the record fills from one column only.
 */
export function ImportColumns({ type, columns, targets, onChange }: ImportColumnsProps) {
  const t = useTranslations('spreadsheetImport.columns');
  const wording = useTypeWording();
  const options = [
    { value: TITLE_TARGET, label: t('title') },
    ...type.fields.map(({ key }) => ({ value: key, label: wording.fieldLabel(type.key, key) })),
  ];

  return (
    <section aria-labelledby="import-columns-heading" className="space-y-3">
      <div className="space-y-1">
        <h2 id="import-columns-heading" className="text-xl font-semibold">
          {t('heading')}
        </h2>
        <p className="text-muted-foreground text-sm">{t('hint')}</p>
      </div>
      <ul className="space-y-3">
        {columns.map(({ index, heading }) => {
          const id = `import-column-${String(index)}`;
          return (
            <li key={index} className="space-y-1.5">
              <Label htmlFor={id}>{t('fills', { heading })}</Label>
              <Select
                id={id}
                value={targets[index] ?? LEAVE_OUT}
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
    </section>
  );
}
