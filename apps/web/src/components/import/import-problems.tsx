'use client';

import {
  CYCLE_TARGET,
  TITLE_TARGET,
  type ImportPreview,
  type TypeDefinition,
} from '@omniva/schemas';
import { TriangleAlert } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useTypeWording } from '@/components/records/use-type-wording';
import { SectionCard } from '@/components/ui/section-card';
import { areaInk } from '@/lib/modules';

/**
 * The rows that will be skipped, and why, in the user's words, on a sunflower card as a warning
 * is. A problem names the part of the row, never what the cell held (CODING_STANDARDS §7).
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
  const partName = (target: string): string => {
    if (target === TITLE_TARGET) return t('name');
    return target === CYCLE_TARGET ? t('cycle') : wording.fieldLabel(type.key, target);
  };
  const skipped = rows.filter(({ problems }) => problems.length > 0);
  if (skipped.length === 0) return null;

  return (
    <SectionCard
      title={t('heading')}
      icon={TriangleAlert}
      description={t('hint')}
      className="bg-area-assets-tint gap-2 p-5 md:p-6"
    >
      <ul className="text-label grid gap-2" style={{ color: areaInk('assets', 'deep') }}>
        {skipped.flatMap(({ rowNumber, problems }) =>
          problems.map(({ target, problem }) => (
            <li key={`${String(rowNumber)}-${target}-${problem}`}>
              {t('row', {
                row: rowNumber,
                part: partName(target),
                problem: t(`kinds.${problem}`),
              })}
            </li>
          )),
        )}
      </ul>
    </SectionCard>
  );
}
