'use client';

import { Mail } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { LinkButton } from '@/components/ui/link-button';
import { QueryStatus } from '@/components/ui/query-status';
import { SectionCard } from '@/components/ui/section-card';
import { useChangeForwardingAddress, useEmailForwarding } from './forwarding-queries';
import { VerifiedSenders } from './verified-senders';

/**
 * The private address the user forwards bills, bookings and letters to, and the senders it
 * accepts mail from (spec, Capture by email forwarding; GLOSSARY.md, Forwarding address). Where
 * the server has no domain to receive forwarded email at, forwarding is off and the card is
 * not shown (ADR 0023).
 */
export function EmailForwardingCard() {
  const t = useTranslations('settings.forwarding');
  const forwarding = useEmailForwarding();
  if (forwarding.data?.isAvailable === false) return null;

  return (
    <SectionCard
      id="email-forwarding"
      icon={Mail}
      title={t('heading')}
      description={t('intro')}
      className="scroll-mt-6"
    >
      {forwarding.data === undefined ? (
        <QueryStatus isError={forwarding.isError} />
      ) : (
        <>
          {forwarding.data.forwardingAddress === null ? null : (
            <ForwardingAddress address={forwarding.data.forwardingAddress} />
          )}
          <VerifiedSenders senders={forwarding.data.senders} />
        </>
      )}
    </SectionCard>
  );
}

function ForwardingAddress({ address }: { readonly address: string }) {
  const t = useTranslations('settings.forwarding');
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');

  async function copyAddress(): Promise<void> {
    try {
      await navigator.clipboard.writeText(address);
      setCopy('copied');
    } catch {
      setCopy('failed');
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <p
          data-testid="forwarding-address"
          className="bg-paper-raised border-border text-label min-h-11 min-w-0 flex-1 rounded-md border-2 px-3.5 py-2.5 break-all select-all"
        >
          {address}
        </p>
        <Button
          variant="outline"
          onClick={() => {
            setCopy('idle');
            void copyAddress();
          }}
        >
          {t('copy')}
        </Button>
      </div>
      <p role="status" className="text-secondary text-muted-foreground empty:hidden">
        {copy === 'copied' ? t('copied') : copy === 'failed' ? t('copyFailed') : ''}
      </p>
      <NewAddress
        onChanged={() => {
          setCopy('idle');
        }}
      />
    </div>
  );
}

/** Asks first: the old address stops working at once. */
function NewAddress({ onChanged }: { readonly onChanged: () => void }) {
  const t = useTranslations('settings.forwarding');
  const change = useChangeForwardingAddress();
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <div>
        <LinkButton
          onClick={() => {
            change.reset();
            setIsOpen(true);
          }}
        >
          {t('newAddress')}
        </LinkButton>
      </div>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('newAddressTitle')}</DialogTitle>
            <DialogDescription>{t('newAddressBody')}</DialogDescription>
          </DialogHeader>
          {change.isError ? <FormAlert>{t('newAddressFailed')}</FormAlert> : null}
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('newAddressKeep')}</Button>
            </DialogClose>
            <Button
              disabled={change.isPending}
              onClick={() => {
                change.mutate(undefined, {
                  onSuccess: () => {
                    onChanged();
                    setIsOpen(false);
                  },
                });
              }}
            >
              {t('newAddressConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
