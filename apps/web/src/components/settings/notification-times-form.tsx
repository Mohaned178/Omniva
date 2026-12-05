'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  CurrencyCodeSchema,
  QuietHoursSchema,
  TimeOfDaySchema,
  TimeZoneSchema,
  type UpdateWorkspaceSettingsRequest,
  type WorkspaceSettings,
} from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { Label } from '@/components/ui/label';
import { useSaveWorkspaceSettings } from './settings-queries';
import { useCurrenciesOffered } from './currencies';
import { deviceTimeZone, timeZonesOffered } from './time-zones';

/** Quiet hours offered to someone who had none: the night, as a new workspace starts. */
const NIGHT = { startsAt: '22:00', endsAt: '07:00' } as const;

const NotificationTimesFormSchema = z
  .object({
    timeZone: TimeZoneSchema,
    /** Empty while no main currency is chosen. */
    mainCurrency: CurrencyCodeSchema.or(z.literal('')),
    keepsQuietHours: z.boolean(),
    startsAt: TimeOfDaySchema,
    endsAt: TimeOfDaySchema,
  })
  // Quiet hours, when kept, follow the shared rules; switched off, their times don't matter.
  .refine(
    ({ keepsQuietHours, startsAt, endsAt }) =>
      !keepsQuietHours || QuietHoursSchema.safeParse({ startsAt, endsAt }).success,
    { path: ['endsAt'], error: 'invalidQuietHours' },
  );
type NotificationTimesFormValues = z.infer<typeof NotificationTimesFormSchema>;

function formValuesOf({
  timeZone,
  quietHours,
  mainCurrency,
}: WorkspaceSettings): NotificationTimesFormValues {
  return {
    // A time zone not chosen yet is proposed from the device, for the user to save or change.
    timeZone: timeZone ?? deviceTimeZone(),
    mainCurrency: mainCurrency ?? '',
    keepsQuietHours: quietHours !== null,
    ...(quietHours ?? NIGHT),
  };
}

function requestOf(values: NotificationTimesFormValues): UpdateWorkspaceSettingsRequest {
  const { timeZone, mainCurrency, keepsQuietHours, startsAt, endsAt } = values;
  return {
    timeZone,
    quietHours: keepsQuietHours ? { startsAt, endsAt } : null,
    // Left out while none is chosen, so saving the other settings never picks a currency.
    ...(mainCurrency !== '' && { mainCurrency }),
  };
}

/** The user's time zone and quiet hours (spec D41, D50; GLOSSARY.md, Time zone, Quiet hours). */
export function NotificationTimesForm({ settings }: { readonly settings: WorkspaceSettings }) {
  const t = useTranslations('settings.when');
  const save = useSaveWorkspaceSettings();
  const [isSaved, setIsSaved] = useState(false);
  const timeZoneId = useId();
  const timeZoneHintId = useId();
  const currencies = useCurrenciesOffered();
  const mainCurrencyId = useId();
  const mainCurrencyHintId = useId();
  const quietHoursId = useId();
  const quietHoursHintId = useId();
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<NotificationTimesFormValues>({
    resolver: zodResolver(NotificationTimesFormSchema),
    defaultValues: formValuesOf(settings),
  });
  const chosenTimeZone = useWatch({ control, name: 'timeZone' });
  const keepsQuietHours = useWatch({ control, name: 'keepsQuietHours' });
  const device = deviceTimeZone();

  async function submit(values: NotificationTimesFormValues): Promise<void> {
    setIsSaved(false);
    await save.mutateAsync(requestOf(values)).then(
      () => {
        setIsSaved(true);
      },
      () => undefined,
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(submit)(event)} className="space-y-6" noValidate>
      <div className="space-y-1.5">
        <Label htmlFor={timeZoneId}>{t('timeZone')}</Label>
        <select
          id={timeZoneId}
          aria-describedby={timeZoneHintId}
          className="bg-background block w-full max-w-sm rounded-md border px-3 py-2 text-base"
          {...register('timeZone')}
        >
          {timeZonesOffered(settings.timeZone).map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </select>
        <p id={timeZoneHintId} className="text-muted-foreground text-sm">
          {t('timeZoneHint')}
        </p>
        {chosenTimeZone === device ? null : (
          <Button
            type="button"
            variant="outline"
            className="py-1.5"
            onClick={() => {
              setValue('timeZone', device);
            }}
          >
            {t('useDevice', { timeZone: device })}
          </Button>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={mainCurrencyId}>{t('mainCurrency')}</Label>
        <select
          id={mainCurrencyId}
          aria-describedby={mainCurrencyHintId}
          className="bg-background block w-full max-w-sm rounded-md border px-3 py-2 text-base"
          {...register('mainCurrency')}
        >
          {settings.mainCurrency === null ? (
            <option value="">{t('mainCurrencyNotChosen')}</option>
          ) : null}
          {currencies.map(({ code, name }) => (
            <option key={code} value={code}>
              {code} · {name}
            </option>
          ))}
        </select>
        <p id={mainCurrencyHintId} className="text-muted-foreground text-sm">
          {t('mainCurrencyHint')}
        </p>
      </div>

      <fieldset className="space-y-3" aria-describedby={quietHoursHintId}>
        <div className="flex items-center gap-2">
          <input
            id={quietHoursId}
            type="checkbox"
            className="size-4"
            {...register('keepsQuietHours')}
          />
          <Label htmlFor={quietHoursId}>{t('keepQuietHours')}</Label>
        </div>
        <p id={quietHoursHintId} className="text-muted-foreground text-sm">
          {t('quietHoursHint')}
        </p>
        {keepsQuietHours ? (
          <div className="grid max-w-sm grid-cols-2 gap-4">
            <FormField type="time" label={t('from')} {...register('startsAt')} />
            <FormField
              type="time"
              label={t('until')}
              error={errors.endsAt ? t('invalidQuietHours') : undefined}
              {...register('endsAt')}
            />
          </div>
        ) : null}
      </fieldset>

      {save.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {t('save')}
        </Button>
        <p role="status" className="text-sm">
          {isSaved ? t('saved') : ''}
        </p>
      </div>
    </form>
  );
}
