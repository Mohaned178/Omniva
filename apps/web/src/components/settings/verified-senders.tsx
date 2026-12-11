'use client';

import type { ForwardingSender } from '@omniva/schemas';
import { Check, Clock, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { FormAlert } from '@/components/ui/form-alert';
import { FormField } from '@/components/ui/form-field';
import { LinkButton } from '@/components/ui/link-button';
import { StatusPill } from '@/components/ui/status-pill';
import {
  AddSenderError,
  useAddForwardingSender,
  useRemoveForwardingSender,
} from './forwarding-queries';

const STATUS_PILL = {
  'sign-in': { tone: 'primary', icon: UserRound },
  verified: { tone: 'success', icon: Check },
  pending: { tone: 'quiet', icon: Clock },
} as const;

/** The addresses whose mail is accepted: each with where it stands, one to add, one to remove. */
export function VerifiedSenders({ senders }: { readonly senders: readonly ForwardingSender[] }) {
  const t = useTranslations('settings.forwarding');
  const headingId = useId();

  return (
    <div className="border-divider-soft flex flex-col gap-3 border-t-2 pt-4">
      <div className="flex flex-col gap-0.5">
        <h3 id={headingId} className="text-label">
          {t('sendersLabel')}
        </h3>
        <p className="text-secondary text-muted-foreground">{t('sendersIntro')}</p>
      </div>
      <ul aria-labelledby={headingId} className="flex flex-col gap-2">
        {senders.map((sender) => (
          <SenderRow key={sender.id ?? sender.address} sender={sender} />
        ))}
      </ul>
      <AddSender />
    </div>
  );
}

function SenderRow({ sender }: { readonly sender: ForwardingSender }) {
  const t = useTranslations('settings.forwarding');
  const remove = useRemoveForwardingSender();
  const { tone, icon } = STATUS_PILL[sender.status];
  const senderId = sender.id;

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-body min-w-0 flex-1 break-all">{sender.address}</span>
      <StatusPill tone={tone} icon={icon}>
        {t(`status.${sender.status}`)}
      </StatusPill>
      {senderId === null ? null : (
        <LinkButton
          aria-label={t('removeLabel', { address: sender.address })}
          disabled={remove.isPending}
          onClick={() => {
            remove.mutate(senderId);
          }}
        >
          {t('remove')}
        </LinkButton>
      )}
      {remove.isError ? <FormAlert>{t('removeFailed')}</FormAlert> : null}
    </li>
  );
}

function AddSender() {
  const t = useTranslations('settings.forwarding');
  const add = useAddForwardingSender();
  const [address, setAddress] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);

  function submit(): void {
    const trimmed = address.trim();
    if (trimmed === '') return;
    setSentTo(null);
    add.mutate(trimmed, {
      onSuccess: () => {
        setSentTo(trimmed);
        setAddress('');
      },
    });
  }

  const error = add.error;
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex flex-col items-start gap-3">
        <div className="w-full">
          <FormField
            type="email"
            autoComplete="off"
            label={t('addLabel')}
            hint={t('addHint')}
            value={address}
            onChange={(event) => {
              setAddress(event.target.value);
            }}
          />
        </div>
        <Button type="submit" variant="outline" disabled={add.isPending}>
          {add.isPending ? t('adding') : t('add')}
        </Button>
      </div>
      <p role="status" className="text-secondary text-muted-foreground empty:hidden">
        {sentTo === null ? '' : t('added', { address: sentTo })}
      </p>
      {error === null ? null : (
        <FormAlert>
          {error instanceof AddSenderError && error.isTooMany ? t('tooMany') : t('addFailed')}
        </FormAlert>
      )}
    </form>
  );
}
