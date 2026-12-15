'use client';

import type { FullExport } from '@omniva/schemas';
import { Download } from '@/components/icons';
import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { ProofOnlyAction, outcomeOf } from '@/components/security/protected-action';
import type { ReauthenticationProof } from '@/components/security/reauthentication-fields';
import { useSecurityOverview } from '@/components/security/security-queries';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { api } from '@/lib/api';
import { ACCOUNT_DELETED_PATH } from '@/lib/routes';
import { useExportDownloadLink, useFullExports, useRefreshFullExports } from './your-data-queries';

/** The id Settings' menu jumps to. */
export const YOUR_DATA_ID = 'your-data';
const DOWNLOAD_HEADING_ID = 'download-my-data';

/** What a full export holds and what it leaves out, in the order the export's own README says. */
const HOLDS = ['records', 'types', 'links', 'captures', 'files'] as const;
const LEAVES_OUT = ['derived', 'activity', 'reminders', 'searches', 'settings', 'files'] as const;

const BYTES_PER_MEGABYTE = 1_000_000;
const BYTES_PER_KILOBYTE = 1_000;

/**
 * What the user may do with everything they have in Omniva (spec L137, M142): take it out as one
 * ZIP, or delete the account for good. Both ask for the password again, and the second the
 * authenticator code too when two-factor sign-in is on.
 */
export function YourDataCard() {
  const t = useTranslations('settings.yourData');
  const security = useSecurityOverview();

  return (
    <SectionCard
      id={YOUR_DATA_ID}
      icon={Download}
      title={t('heading')}
      description={t('intro')}
      className="border-destructive scroll-mt-6 gap-6 border-dashed [&>section]:border-divider-soft [&>section+section]:border-t-2 [&>section+section]:pt-6"
    >
      {security.data === undefined ? (
        <QueryStatus isError={security.isError} />
      ) : (
        <>
          <DownloadMyData isTwoFactorOn={security.data.twoFactor.isOn} />
          <DeleteMyAccount isTwoFactorOn={security.data.twoFactor.isOn} />
        </>
      )}
    </SectionCard>
  );
}

function DownloadMyData({ isTwoFactorOn }: { readonly isTwoFactorOn: boolean }) {
  const t = useTranslations('settings.yourData.download');
  const workspaceId = useWorkspaceId();
  const refresh = useRefreshFullExports();
  const exports = useFullExports();

  async function requestExport(proof: ReauthenticationProof) {
    const { error, response } = await api.POST('/v1/workspaces/{workspaceId}/exports', {
      params: { path: { workspaceId } },
      body: proof,
    });
    if (response.ok) await refresh();
    return outcomeOf(response, error);
  }

  return (
    <section aria-labelledby={DOWNLOAD_HEADING_ID} className="flex flex-col gap-3.5">
      <h3 id={DOWNLOAD_HEADING_ID} className="text-body font-extrabold">
        {t('heading')}
      </h3>
      <p>{t('intro')}</p>
      <ExportContents />
      {exports.data === undefined ? (
        <QueryStatus isError={exports.isError} shape="lines" />
      ) : (
        <LatestExport latest={exports.data[0]} />
      )}
      <div>
        <ProofOnlyAction
          label={t('action')}
          confirmLabel={t('confirm')}
          isTwoFactorOn={isTwoFactorOn}
          act={requestExport}
        >
          <p className="text-secondary text-muted-foreground">{t('confirmNote')}</p>
        </ProofOnlyAction>
      </div>
    </section>
  );
}

/** What the ZIP holds and what it leaves out, as its own README says. */
function ExportContents() {
  const t = useTranslations('settings.yourData.download');
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <ContentsList label={t('holdsLabel')} items={HOLDS.map((id) => t(`holds.${id}`))} />
      <ContentsList
        label={t('leavesOutLabel')}
        items={LEAVES_OUT.map((id) => t(`leavesOut.${id}`))}
      />
      <p className="text-secondary text-muted-foreground sm:col-span-2">{t('keepSafe')}</p>
    </div>
  );
}

function ContentsList({
  label,
  items,
}: {
  readonly label: string;
  readonly items: readonly string[];
}) {
  const labelId = useId();
  return (
    <div className="flex flex-col gap-1.5">
      <p id={labelId} className="text-label">
        {label}
      </p>
      <ul
        aria-labelledby={labelId}
        className="text-secondary text-muted-foreground list-disc space-y-1 ps-5"
      >
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** Where the newest export stands, from what the API says: preparing, ready, failed or ended. */
function LatestExport({ latest }: { readonly latest: FullExport | undefined }) {
  const t = useTranslations('settings.yourData.download');
  if (latest === undefined) return null;
  return (
    <div role="status" className="flex flex-col gap-3">
      {latest.status === 'preparing' ? <p>{t('preparing')}</p> : null}
      {latest.status === 'ready' ? <ReadyExport latest={latest} /> : null}
      {latest.status === 'failed' ? <p>{t('failed')}</p> : null}
      {latest.status === 'expired' ? <p>{t('expired')}</p> : null}
    </div>
  );
}

function ReadyExport({ latest }: { readonly latest: FullExport }) {
  const t = useTranslations('settings.yourData.download');
  const format = useFormatter();
  const link = useExportDownloadLink();
  const until =
    latest.expiresAt === null
      ? ''
      : format.dateTime(new Date(latest.expiresAt), { dateStyle: 'medium', timeStyle: 'short' });

  return (
    <>
      <p>{t('ready', { size: sizeText(latest.sizeBytes, format.number), until })}</p>
      <div>
        <Button
          disabled={link.isPending}
          onClick={() => {
            link.mutate(latest.id, {
              onSuccess: (url) => {
                window.location.assign(url);
              },
            });
          }}
        >
          {t('save')}
        </Button>
      </div>
      {link.isError ? <FormAlert>{t('saveFailed')}</FormAlert> : null}
    </>
  );
}

/** "2.4 MB", or "180 kB" for a small one; nothing while the size is not known. */
function sizeText(
  bytes: number | null,
  formatNumber: ReturnType<typeof useFormatter>['number'],
): string {
  if (bytes === null) return '';
  const isMegabytes = bytes >= BYTES_PER_MEGABYTE;
  return formatNumber(bytes / (isMegabytes ? BYTES_PER_MEGABYTE : BYTES_PER_KILOBYTE), {
    style: 'unit',
    unit: isMegabytes ? 'megabyte' : 'kilobyte',
    maximumFractionDigits: 1,
  });
}

const DOWNLOAD_ANCHOR = `#${DOWNLOAD_HEADING_ID}`;

function DeleteMyAccount({ isTwoFactorOn }: { readonly isTwoFactorOn: boolean }) {
  const t = useTranslations('settings.yourData.delete');

  async function deleteAccount(proof: ReauthenticationProof) {
    const { error, response } = await api.POST('/v1/user/deletion', { body: proof });
    // The session is gone, so the page leaves the app for good: a full navigation drops every
    // cached answer, and the app's own sign-in redirect never gets to run.
    if (response.ok) window.location.assign(ACCOUNT_DELETED_PATH);
    return outcomeOf(response, error);
  }

  return (
    <section aria-labelledby="delete-my-account" className="flex flex-col gap-3.5">
      <h3 id="delete-my-account" className="text-body font-extrabold">
        {t('heading')}
      </h3>
      <p>{t('intro')}</p>
      <div>
        <ProofOnlyAction
          label={t('action')}
          confirmLabel={t('confirm')}
          variant="destructive"
          isTwoFactorOn={isTwoFactorOn}
          act={deleteAccount}
        >
          <div className="space-y-2">
            <p className="text-label">{t('statementTitle')}</p>
            <p>{t('statement')}</p>
            <p>
              {t('downloadFirst')}{' '}
              <a href={DOWNLOAD_ANCHOR} className="text-primary-text underline underline-offset-2">
                {t('downloadFirstLink')}
              </a>
            </p>
          </div>
        </ProofOnlyAction>
      </div>
    </section>
  );
}
