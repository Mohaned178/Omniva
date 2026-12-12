'use client';

import { DigestCadenceSchema, type DigestSettings } from '@omniva/schemas';
import { Mail } from '@/components/icons';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState } from 'react';
import { SwitchRow } from '@/components/settings/switch-row';
import { FormAlert } from '@/components/ui/form-alert';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { DIGEST_PATH } from '@/lib/routes';
import { useDigestSettings, useSaveDigestSettings } from './digest-queries';

/** How the digest comes: how often, and whether it suggests connections or says a week is quiet. */
export function DigestSettingsSection() {
  const t = useTranslations('digest.settings');
  const settings = useDigestSettings();

  return (
    <SectionCard id="digest" icon={Mail} title={t('heading')} className="scroll-mt-6">
      {settings.data === undefined ? (
        <QueryStatus isError={settings.isError} />
      ) : (
        <DigestSettingsForm settings={settings.data} />
      )}
      {/* The sidebar has no Digest row: this is the way to it on a computer. */}
      <p>
        <Link
          href={DIGEST_PATH}
          className="text-label text-primary-text inline-flex min-h-11 items-center underline underline-offset-2"
        >
          {t('latestLink')}
        </Link>
      </p>
    </SectionCard>
  );
}

/** Each choice is saved as it is made: there is nothing to fill in. */
function DigestSettingsForm({ settings }: { readonly settings: DigestSettings }) {
  const t = useTranslations('digest.settings');
  const save = useSaveDigestSettings();
  const [isSaved, setIsSaved] = useState(false);

  function choose(change: Partial<DigestSettings>): void {
    setIsSaved(false);
    save.mutate(
      { ...settings, ...change },
      {
        onSuccess: () => {
          setIsSaved(true);
        },
      },
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <span aria-hidden="true" className="text-label">
          {t('cadence')}
        </span>
        <SegmentedControl
          label={t('cadence')}
          size="compact"
          gridBelow="narrow"
          value={settings.cadence}
          disabled={save.isPending}
          onValueChange={(value) => {
            choose({ cadence: DigestCadenceSchema.parse(value) });
          }}
          options={DigestCadenceSchema.options.map((cadence) => ({
            value: cadence,
            label: t(`cadences.${cadence}`),
          }))}
        />
      </div>
      <SwitchRow
        label={t('suggestsConnections')}
        hint={t('suggestsConnectionsHint')}
        checked={settings.suggestsConnections}
        disabled={save.isPending}
        onCheckedChange={(checked) => {
          choose({ suggestsConnections: checked });
        }}
      />
      <SwitchRow
        label={t('saysWhenQuiet')}
        checked={settings.saysWhenQuiet}
        disabled={save.isPending}
        onCheckedChange={(checked) => {
          choose({ saysWhenQuiet: checked });
        }}
      />
      <p role="status" className="text-secondary text-muted-foreground empty:hidden">
        {isSaved ? t('saved') : ''}
      </p>
      {save.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
    </div>
  );
}
