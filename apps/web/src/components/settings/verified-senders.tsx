'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import {
  AddForwardingSenderRequestSchema,
  type AddForwardingSenderRequest,
  type ForwardingSender,
} from '@omniva/schemas';
import { Check, Clock, UserRound } from '@/components/icons';
import { useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { useForm } from 'react-hook-form';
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
  const [sentTo, setSentTo] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddForwardingSenderRequest>({
    resolver: zodResolver(AddForwardingSenderRequestSchema),
    defaultValues: { address: '' },
  });

  function submit({ address }: AddForwardingSenderRequest): void {
    setSentTo(null);
    add.mutate(address, {
      onSuccess: () => {
        setSentTo(address);
        reset();
      },
    });
  }

  const error = add.error;
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => void handleSubmit(submit)(event)}
    >
      <div className="flex flex-col items-start gap-3">
        <div className="w-full">
          <FormField
            type="email"
            autoComplete="off"
            label={t('addLabel')}
            hint={t('addHint')}
            error={errors.address ? t('invalidAddress') : undefined}
            {...register('address', { setValueAs: trimmed })}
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

/** What the user typed without the spaces around it. */
function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}
