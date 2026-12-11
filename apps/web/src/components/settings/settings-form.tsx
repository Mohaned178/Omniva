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
import { useState, type ReactNode } from 'react';
import { FormProvider, useForm, useFormContext } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { deviceTimeZone } from './time-zones';
import { SettingsSavedProvider, useSettingsSaved } from './settings-saved';
import { useSaveWorkspaceSettings } from './settings-queries';

/** Quiet hours offered to someone who had none: the night, as a new workspace starts. */
const NIGHT = { startsAt: '22:00', endsAt: '07:00' } as const;

const SettingsFormSchema = z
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
export type SettingsFormValues = z.infer<typeof SettingsFormSchema>;

function formValuesOf({
  timeZone,
  quietHours,
  mainCurrency,
}: WorkspaceSettings): SettingsFormValues {
  return {
    // A time zone not chosen yet is proposed from the device, for the user to save or change.
    timeZone: timeZone ?? deviceTimeZone(),
    mainCurrency: mainCurrency ?? '',
    keepsQuietHours: quietHours !== null,
    ...(quietHours ?? NIGHT),
  };
}

function requestOf(values: SettingsFormValues): UpdateWorkspaceSettingsRequest {
  const { timeZone, mainCurrency, keepsQuietHours, startsAt, endsAt } = values;
  return {
    timeZone,
    quietHours: keepsQuietHours ? { startsAt, endsAt } : null,
    // Left out while none is chosen, so saving the other settings never picks a currency.
    ...(mainCurrency !== '' && { mainCurrency }),
  };
}

/**
 * The form behind the Notifications and the Time zone and money cards: it holds their fields, and
 * the one "Save settings" button sits at its end (spec D41, D50; GLOSSARY.md, Time zone, Quiet
 * hours). Saving is explicit, so nothing changes until the user says so.
 */
export function SettingsForm({
  settings,
  children,
}: {
  readonly settings: WorkspaceSettings;
  readonly children: ReactNode;
}) {
  const save = useSaveWorkspaceSettings();
  const [isSaved, setIsSaved] = useState(false);
  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(SettingsFormSchema),
    defaultValues: formValuesOf(settings),
  });

  async function submit(values: SettingsFormValues): Promise<void> {
    setIsSaved(false);
    await save.mutateAsync(requestOf(values)).then(
      () => {
        setIsSaved(true);
      },
      () => undefined,
    );
  }

  return (
    <FormProvider {...form}>
      <form
        onSubmit={(event) => void form.handleSubmit(submit)(event)}
        className="flex flex-col gap-6"
        noValidate
      >
        <SettingsSavedProvider value={{ isSaved, isError: save.isError }}>
          {children}
        </SettingsSavedProvider>
      </form>
    </FormProvider>
  );
}

/** The end of the form: the one save button and what came of it. */
export function SettingsSaveRow() {
  const t = useTranslations('settings.when');
  const { isSaved, isError } = useSettingsSaved();
  const {
    formState: { isSubmitting },
  } = useFormContext<SettingsFormValues>();
  return (
    <div className="flex flex-col gap-3">
      {isError ? <FormAlert>{t('failed')}</FormAlert> : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={isSubmitting}>
          {t('save')}
        </Button>
        <p role="status" className="text-secondary text-muted-foreground">
          {isSaved ? t('saved') : ''}
        </p>
      </div>
    </div>
  );
}
