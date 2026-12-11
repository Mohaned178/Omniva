'use client';

import type { Device } from '@omniva/schemas';
import { useFormatter, useTranslations } from 'next-intl';
import { useId } from 'react';
import { QueryStatus } from '@/components/ui/query-status';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { useDevices, useRefreshSecurity } from './security-queries';

/** Every Device the user is signed in on; any can be signed out, or all but this one. */
export function DevicesPanel() {
  const t = useTranslations('security.devices');
  const headingId = useId();
  const devices = useDevices();
  const refresh = useRefreshSecurity();

  return (
    <section aria-labelledby={headingId} className="space-y-3">
      <h3 id={headingId} className="text-body font-extrabold">
        {t('heading')}
      </h3>
      {devices.data === undefined ? (
        <QueryStatus isError={devices.isError} />
      ) : (
        <>
          <ul className="space-y-3">
            {devices.data.map((device) => (
              <DeviceItem key={device.id} device={device} onSignedOut={refresh} />
            ))}
          </ul>
          {devices.data.length > 1 ? (
            <Button
              variant="outline"
              onClick={() =>
                void api.POST('/v1/security/devices/sign-out-others').then(() => refresh())
              }
            >
              {t('signOutOthers')}
            </Button>
          ) : null}
        </>
      )}
    </section>
  );
}

function DeviceItem({
  device,
  onSignedOut,
}: {
  readonly device: Device;
  readonly onSignedOut: () => Promise<void>;
}) {
  const t = useTranslations('security.devices');
  const format = useFormatter();
  const lastActive = format.dateTime(new Date(device.lastActiveAt), {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return (
    <li className="flex flex-wrap items-center gap-3">
      <p className="flex-1">
        <span className="font-medium">{device.description}</span>{' '}
        <span className="text-muted-foreground text-secondary">
          {device.isThisDevice ? t('thisDevice') : t('lastActive', { date: lastActive })}
        </span>
      </p>
      {device.isThisDevice ? null : (
        <Button
          variant="outline"
          className="py-1.5"
          onClick={() =>
            void api
              .DELETE('/v1/security/devices/{deviceId}', {
                params: { path: { deviceId: device.id } },
              })
              .then(() => onSignedOut())
          }
        >
          {t('signOut', { device: device.description })}
        </Button>
      )}
    </li>
  );
}
