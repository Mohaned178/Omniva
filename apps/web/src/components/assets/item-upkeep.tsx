'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { minorUnitsOfAmountText } from '@omniva/domain-rules';
import {
  MAINTENANCE_KINDS,
  MaintenanceKindSchema,
  RecordTitleSchema,
  isKnownCurrency,
  type RecordView,
} from '@omniva/schemas';
import { CALENDAR_DAY } from './calendar-day';
import { Wrench } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { useRecordLinks } from '@/components/links/link-queries';
import { useTypeWording } from '@/components/records/use-type-wording';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { recordPath } from '@/lib/routes';
import { useLogMaintenance, type LogMaintenanceBody } from './assets-queries';
import { RevealForm } from '@/components/ui/reveal-form';
import { SectionCard } from '@/components/ui/section-card';

const formSchema = z
  .object({
    title: RecordTitleSchema,
    kind: MaintenanceKindSchema,
    doneOn: z.string().regex(CALENDAR_DAY),
    details: z.string().trim(),
    cost: z.string().trim(),
    currency: z.string().trim(),
  })
  .refine(
    ({ cost, currency }) =>
      cost === '' ||
      (isKnownCurrency(currency) && (minorUnitsOfAmountText(cost, currency) ?? -1) >= 0),
    { path: ['cost'] },
  );
type FormValues = z.infer<typeof formSchema>;

/** What the form says, as the request the API takes. */
function requestOf({
  title,
  kind,
  doneOn,
  details,
  cost,
  currency,
}: FormValues): LogMaintenanceBody {
  const minorUnits = cost === '' ? undefined : minorUnitsOfAmountText(cost, currency);
  return {
    title,
    kind,
    doneOn,
    ...(details !== '' && { details }),
    ...(minorUnits !== undefined && { cost: { minorUnits, currency } }),
  };
}

/** The work done to an Item, newest log last, and a way to log more with what it cost (spec H2 95). */
export function ItemUpkeep({ record }: { readonly record: RecordView }) {
  const t = useTranslations('assets.upkeep');
  const wording = useTypeWording();
  const links = useRecordLinks(record.id);
  const work = (links.data ?? []).filter(
    ({ relationship, direction }) => relationship === 'maintains' && direction === 'incoming',
  );

  return (
    <SectionCard title={t('heading')} icon={Wrench}>
      {work.length === 0 ? (
        <p className="text-muted-foreground">{t('empty')}</p>
      ) : (
        <ul className="space-y-1">
          {work.map(({ id, record: done }) => (
            <li key={id}>
              <Link href={recordPath(done.id)} className="underline">
                {done.title}
              </Link>{' '}
              <span className="text-muted-foreground text-sm">
                {wording.typeName(done.typeKey)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <RevealForm openLabel={t('logHeading')}>
        {(close) => <LogWorkForm recordId={record.id} onClose={close} />}
      </RevealForm>
    </SectionCard>
  );
}

function LogWorkForm({
  recordId,
  onClose,
}: {
  readonly recordId: string;
  readonly onClose: () => void;
}) {
  const t = useTranslations('assets.upkeep');
  const tReveal = useTranslations('assets.reveal');
  const kindId = useId();
  const detailsId = useId();
  const log = useLogMaintenance(recordId);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { title: '', kind: 'repair', doneOn: '', details: '', cost: '', currency: '' },
  });

  function submit(values: FormValues): void {
    log.mutate(requestOf(values), {
      onSuccess: () => {
        reset();
        onClose();
      },
    });
  }

  return (
    <form
      noValidate
      aria-label={t('logHeading')}
      onSubmit={(event) => void handleSubmit(submit)(event)}
      className="max-w-xl space-y-3"
    >
      <h3 className="text-lg font-semibold">{t('logHeading')}</h3>
      {log.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      <FormField
        label={t('title')}
        error={errors.title ? t('invalid') : undefined}
        {...register('title')}
      />
      <div className="space-y-1.5">
        <Label htmlFor={kindId}>{t('kind')}</Label>
        <Select id={kindId} {...register('kind')}>
          {MAINTENANCE_KINDS.map((kind) => (
            <option key={kind} value={kind}>
              {t(`kinds.${kind}`)}
            </option>
          ))}
        </Select>
      </div>
      <FormField
        label={t('doneOn')}
        type="date"
        error={errors.doneOn ? t('invalid') : undefined}
        {...register('doneOn')}
      />
      <div className="space-y-1.5">
        <Label htmlFor={detailsId}>{t('details')}</Label>
        <Textarea id={detailsId} {...register('details')} />
      </div>
      <FormField
        label={t('cost')}
        hint={t('costHint')}
        inputMode="decimal"
        autoComplete="off"
        error={errors.cost ? t('invalid') : undefined}
        {...register('cost')}
      />
      <FormField
        label={t('currency')}
        hint={t('currencyHint')}
        autoComplete="off"
        {...register('currency')}
      />
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" disabled={log.isPending}>
          {log.isPending ? t('saving') : t('save')}
        </Button>
        <Button variant="outline" onClick={onClose}>
          {tReveal('cancel')}
        </Button>
      </div>
    </form>
  );
}
