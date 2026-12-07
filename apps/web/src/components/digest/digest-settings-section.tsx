'use client';

import { DigestCadenceSchema, type DigestSettings } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { useId, useState } from 'react';
import { QueryStatus } from '@/components/ui/query-status';
import { FormAlert } from '@/components/ui/form-alert';
import { Label } from '@/components/ui/label';
import { DIGEST_PATH } from '@/lib/routes';
import { useDigestSettings, useSaveDigestSettings } from './digest-queries';

/** How the digest comes: how often, and whether it suggests connections or says a week is quiet. */
export function DigestSettingsSection() {
  const t = useTranslations('digest.settings');
  const headingId = useId();
  const settings = useDigestSettings();

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <h2 id={headingId} className="text-xl font-semibold">
        {t('heading')}
      </h2>
      {settings.data === undefined ? (
        <QueryStatus isError={settings.isError} />
      ) : (
        <DigestSettingsForm settings={settings.data} />
      )}
      {/* The sidebar has no Digest row: this is the way to it on a computer. */}
      <p>
        <Link href={DIGEST_PATH} className="underline">
          {t('latestLink')}
        </Link>
      </p>
    </section>
  );
}

/** Each choice is saved as it is made: there is nothing to fill in. */
function DigestSettingsForm({ settings }: { readonly settings: DigestSettings }) {
  const t = useTranslations('digest.settings');
  const save = useSaveDigestSettings();
  const [isSaved, setIsSaved] = useState(false);
  const cadenceId = useId();
  const connectionsId = useId();
  const quietId = useId();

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
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={cadenceId}>{t('cadence')}</Label>
        <select
          id={cadenceId}
          value={settings.cadence}
          disabled={save.isPending}
          className="bg-background block w-full max-w-sm rounded-md border px-3 py-2 text-base"
          onChange={(event) => {
            choose({ cadence: DigestCadenceSchema.parse(event.target.value) });
          }}
        >
          {DigestCadenceSchema.options.map((cadence) => (
            <option key={cadence} value={cadence}>
              {t(`cadences.${cadence}`)}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-2">
        <input
          id={connectionsId}
          type="checkbox"
          checked={settings.suggestsConnections}
          disabled={save.isPending}
          onChange={(event) => {
            choose({ suggestsConnections: event.target.checked });
          }}
        />
        <Label htmlFor={connectionsId}>{t('suggestsConnections')}</Label>
      </div>
      <div className="flex items-center gap-2">
        <input
          id={quietId}
          type="checkbox"
          checked={settings.saysWhenQuiet}
          disabled={save.isPending}
          onChange={(event) => {
            choose({ saysWhenQuiet: event.target.checked });
          }}
        />
        <Label htmlFor={quietId}>{t('saysWhenQuiet')}</Label>
      </div>
      {isSaved ? <p role="status">{t('saved')}</p> : null}
      {save.isError ? <FormAlert>{t('failed')}</FormAlert> : null}
    </div>
  );
}
