'use client';

import { Globe } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { useFormContext, useWatch } from 'react-hook-form';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { SectionCard } from '@/components/ui/section-card';
import { Select } from '@/components/ui/select';
import type { WorkspaceSettings } from '@omniva/schemas';
import { useCurrenciesOffered } from './currencies';
import { SettingsSaveRow, type SettingsFormValues } from './settings-form';
import { deviceTimeZone, timeZonesOffered } from './time-zones';

/** The time zone days are counted in, and the currency totals are shown in (spec D41, D50). */
export function TimeAndMoneyCard({ settings }: { readonly settings: WorkspaceSettings }) {
  const t = useTranslations('settings');
  const w = useTranslations('settings.when');
  const { register, control, setValue } = useFormContext<SettingsFormValues>();
  const currencies = useCurrenciesOffered();
  const timeZoneId = useId();
  const timeZoneHintId = useId();
  const mainCurrencyId = useId();
  const mainCurrencyHintId = useId();
  const chosenTimeZone = useWatch({ control, name: 'timeZone' });
  const device = deviceTimeZone();

  return (
    <SectionCard
      id="time-zone-and-money"
      icon={Globe}
      title={t('timeAndMoney.heading')}
      className="scroll-mt-6"
    >
      <div className="space-y-1.5">
        <Label htmlFor={timeZoneId}>{w('timeZone')}</Label>
        <Select id={timeZoneId} aria-describedby={timeZoneHintId} {...register('timeZone')}>
          {timeZonesOffered(settings.timeZone).map((zone) => (
            <option key={zone} value={zone}>
              {zone}
            </option>
          ))}
        </Select>
        <p id={timeZoneHintId} className="text-secondary text-muted-foreground">
          {w('timeZoneHint')}
        </p>
        {chosenTimeZone === device ? null : (
          <Button
            type="button"
            variant="outline"
            className="min-h-11 py-1.5"
            onClick={() => {
              setValue('timeZone', device);
            }}
          >
            {w('useDevice', { timeZone: device })}
          </Button>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={mainCurrencyId}>{w('mainCurrency')}</Label>
        <Select
          id={mainCurrencyId}
          aria-describedby={mainCurrencyHintId}
          {...register('mainCurrency')}
        >
          {settings.mainCurrency === null ? (
            <option value="">{w('mainCurrencyNotChosen')}</option>
          ) : null}
          {currencies.map(({ code, name }) => (
            <option key={code} value={code}>
              {code} — {name}
            </option>
          ))}
        </Select>
        <p id={mainCurrencyHintId} className="text-secondary text-muted-foreground">
          {w('mainCurrencyHint')}
        </p>
      </div>

      <SettingsSaveRow />
    </SectionCard>
  );
}
