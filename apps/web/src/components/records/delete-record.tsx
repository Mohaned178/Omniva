'use client';

import type { LinkView, RecordView } from '@omniva/schemas';
import { useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useWorkspaceId } from '@/components/app/use-workspace-id';
import { useRecordLinks } from '@/components/links/link-queries';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { FormAlert } from '@/components/ui/form-alert';
import { QueryStatus } from '@/components/ui/query-status';
import { api } from '@/lib/api';
import { modulePath } from '@/lib/routes';
import { toast } from '@/lib/toast';
import { useTypeWording } from './use-type-wording';

/** What the API answers, as a conflict, when the record's links are not the ones the user saw. */
const LINKS_CHANGED_CODE = 'LINKS_CHANGED_SINCE_SHOWN';

/** How a try at deleting ended, in the three ways the dialog tells apart. */
type Outcome = 'deleted' | 'links-changed' | 'failed';

/**
 * Deleting a record for good (GLOSSARY.md, Deletion; spec C36, C37). The dialog lists every link
 * that goes with it and asks once; the request names exactly the links on show, so a link made
 * since is never taken away unseen. If one appeared, the dialog shows the list again and asks
 * again. Archiving, which keeps the record, is named as the other way.
 */
export function DeleteRecord({ record }: { readonly record: RecordView }) {
  const t = useTranslations('records.delete');
  const [isOpen, setIsOpen] = useState(false);
  const links = useRecordLinks(record.id);

  return (
    <>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogTrigger asChild>
          <Button
            variant="destructive"
            className="print:hidden"
            onClick={() => {
              // What is listed must be what is there now, not what the page asked for earlier.
              void links.refetch();
            }}
          >
            {t('action')}
          </Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('title', { title: record.title })}</DialogTitle>
            <DialogDescription>{t('description')}</DialogDescription>
          </DialogHeader>
          {links.data === undefined ? (
            <QueryStatus isError={links.isError} shape="lines" />
          ) : (
            <DeleteForm
              record={record}
              links={links.data}
              isRefreshing={links.isFetching}
              onRefresh={() => links.refetch()}
            />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function DeleteForm({
  record,
  links,
  isRefreshing,
  onRefresh,
}: {
  readonly record: RecordView;
  readonly links: readonly LinkView[];
  readonly isRefreshing: boolean;
  readonly onRefresh: () => Promise<unknown>;
}) {
  const t = useTranslations('records.delete');
  const wording = useTypeWording();
  const deletion = useRecordDeletion(record);

  return (
    <>
      {deletion.outcome === 'links-changed' ? <FormAlert>{t('linksChanged')}</FormAlert> : null}
      {deletion.outcome === 'failed' ? <FormAlert>{t('failed')}</FormAlert> : null}
      {links.length === 0 ? (
        <p>{t('noLinks')}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-label">{t('linksHeading')}</p>
          <ul aria-label={t('linksLabel')} className="flex flex-col gap-1.5">
            {links.map((link) => (
              <li
                key={link.id}
                className="bg-paper-raised border-border rounded-md border-2 px-3.5 py-2.5"
              >
                <span className="text-label">{link.record.title}</span>
                <span className="text-secondary text-muted-foreground">
                  {' · '}
                  {wording.typeName(link.record.typeKey)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p>{t('whatGoes')}</p>
      <p className="text-secondary text-muted-foreground">{t('exportsEnded')}</p>
      <DialogFooter>
        <DialogClose asChild>
          <Button variant="outline">{t('keep')}</Button>
        </DialogClose>
        <Button
          variant="destructive"
          disabled={deletion.isPending || isRefreshing}
          onClick={() => {
            void deletion.run(links.map(({ id }) => id)).then((outcome) => {
              // Look at the links again, as they are now, before being asked a second time.
              if (outcome === 'links-changed') return onRefresh();
              return undefined;
            });
          }}
        >
          {t('confirm')}
        </Button>
      </DialogFooter>
    </>
  );
}

/** Deletes the record, naming the links the user was shown; goes to its area once it is gone. */
function useRecordDeletion(record: RecordView) {
  const workspaceId = useWorkspaceId();
  const router = useRouter();
  const t = useTranslations('records.delete');
  const [outcome, setOutcome] = useState<Outcome>();
  const mutation = useMutation({
    mutationFn: async (shownLinkIds: readonly string[]): Promise<Outcome> => {
      const { error, response } = await api.POST(
        '/v1/workspaces/{workspaceId}/records/{recordId}/deletion',
        {
          params: { path: { workspaceId, recordId: record.id } },
          body: { shownLinkIds: [...shownLinkIds] },
        },
      );
      if (response.ok) return 'deleted';
      return error?.code === LINKS_CHANGED_CODE ? 'links-changed' : 'failed';
    },
  });

  async function run(shownLinkIds: readonly string[]): Promise<Outcome> {
    setOutcome(undefined);
    const result = await mutation.mutateAsync(shownLinkIds).catch((): Outcome => 'failed');
    setOutcome(result);
    // Leaving the page is what refreshes the lists: they are asked for again as they open, and
    // nothing asks again for the record that is no longer there.
    if (result === 'deleted') {
      toast(t('deleted', { title: record.title }));
      router.replace(modulePath(record.homeModule));
    }
    return result;
  }

  return { run, outcome, isPending: mutation.isPending };
}
