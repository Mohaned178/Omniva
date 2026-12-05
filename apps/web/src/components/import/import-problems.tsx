'use client';

import { TITLE_TARGET, type ImportPreview, type TypeDefinition } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useTypeWording } from '@/components/records/use-type-wording';

/**
 * The rows that will be skipped, and why, in the user's words. A problem names the part of the
 * row, never what the cell held (CODING_STANDARDS §7).
 */
export function ImportProblems({
  type,
  rows,
}: {
  readonly type: TypeDefinition;
  readonly rows: ImportPreview['rows'];
}) {
  const t = useTranslations('spreadsheetImport.problems');
  const wording = useTypeWording();
  const skipped = rows.filter(({ problems }) => problems.length > 0);
  if (skipped.length === 0) return null;

  return (
    <section aria-labelledby="import-problems-heading" className="space-y-2">
      <h2 id="import-problems-heading" className="text-xl font-semibold">
        {t('heading')}
      </h2>
      <p className="text-muted-foreground text-sm">{t('hint')}</p>
      <ul className="space-y-1">
        {skipped.flatMap(({ rowNumber, problems }) =>
          problems.map(({ target, problem }) => (
            <li key={`${String(rowNumber)}-${target}-${problem}`}>
              {t('row', {
                row: rowNumber,
                part: target === TITLE_TARGET ? t('name') : wording.fieldLabel(type.key, target),
                problem: t(`kinds.${problem}`),
              })}
            </li>
          )),
        )}
      </ul>
    </section>
  );
}
