'use client';

import { Settings } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { Controller, useFormContext, useWatch } from 'react-hook-form';
import { FormField } from '@/components/ui/form-field';
import { SectionCard } from '@/components/ui/section-card';
import type { SettingsFormValues } from './settings-form';
import { SwitchRow } from './switch-row';

/** Whether reminder emails hold back overnight, and when the night is (spec D50). */
export function NotificationsCard() {
  const t = useTranslations('settings');
  const w = useTranslations('settings.when');
  const {
    register,
    control,
    formState: { errors },
  } = useFormContext<SettingsFormValues>();
  const keepsQuietHours = useWatch({ control, name: 'keepsQuietHours' });

  return (
    <SectionCard
      id="notifications"
      icon={Settings}
      title={t('notifications.heading')}
      description={t('notifications.intro')}
      className="scroll-mt-6"
    >
      <Controller
        control={control}
        name="keepsQuietHours"
        render={({ field }) => (
          <SwitchRow
            label={w('keepQuietHours')}
            hint={w('quietHoursHint')}
            checked={field.value}
            onCheckedChange={field.onChange}
          />
        )}
      />
      {keepsQuietHours ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormField type="time" label={w('from')} {...register('startsAt')} />
          <FormField
            type="time"
            label={w('until')}
            error={errors.endsAt ? w('invalidQuietHours') : undefined}
            {...register('endsAt')}
          />
        </div>
      ) : null}
    </SectionCard>
  );
}
