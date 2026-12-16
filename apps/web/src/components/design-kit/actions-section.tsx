'use client';

import type { CurrentSession, TypeDefinition } from '@omniva/schemas';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { AddMenu } from '@/components/app/add-menu';
import { CURRENT_SESSION_QUERY_KEY } from '@/components/app/use-current-session';
import { recordKeys } from '@/components/records/record-queries';
import { Button } from '@/components/ui/button';
import { ButtonLink } from '@/components/ui/button-link';
import { Chip, ChipGroup } from '@/components/ui/chip';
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
import { Label } from '@/components/ui/label';
import { SegmentedControl } from '@/components/ui/segmented-control';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/lib/toast';
import { KitDemo, KitSection } from './kit-parts';

const WORKSPACE_ID = 'kit-workspace';

const SESSION: CurrentSession = {
  user: { id: 'kit-user', email: 'sam@example.com' },
  personalWorkspace: { id: WORKSPACE_ID, role: 'owner', mePersonId: 'kit-person' },
  pendingSecondFactorReset: null,
  isEmailForwardingAvailable: true,
};

const TYPE_FOR = (
  key: string,
  block: TypeDefinition['block'],
  homeModule: TypeDefinition['homeModule'],
): TypeDefinition => ({
  key,
  block,
  homeModule,
  fields: [],
  keyDateFields: [],
  defaultReminderRules: [],
  dateOrder: [],
});

const TYPES: readonly TypeDefinition[] = [
  TYPE_FOR('passport', 'document', 'documents'),
  TYPE_FOR('vehicle', 'item', 'assets'),
  TYPE_FOR('subscription', 'obligation', 'subscriptions'),
  TYPE_FOR('trip', 'plan', 'travel'),
];

/**
 * A query client of the kit's own, already holding a session and the Types, so the Add menu
 * lists real Types without a request. It never refetches, so the kit works with no API running.
 */
function useKitQueryClient(): QueryClient {
  const [client] = useState(() => {
    const created = new QueryClient({
      defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchOnMount: false } },
    });
    created.setQueryData(CURRENT_SESSION_QUERY_KEY, SESSION);
    created.setQueryData(recordKeys.types(WORKSPACE_ID), TYPES);
    return created;
  });
  return client;
}

export function ActionsSection() {
  const t = useTranslations('designKit.actions');
  const client = useKitQueryClient();
  return (
    <KitSection name="actions">
      <KitDemo title={t('buttons')}>
        <Button>{t('primary')}</Button>
        <Button variant="outline">{t('outline')}</Button>
        <Button disabled>{t('disabled')}</Button>
        <ButtonLink href="#kit-actions" variant="outline">
          {t('buttonLink')}
        </ButtonLink>
      </KitDemo>
      <KitDemo title={t('toast')}>
        <Button variant="outline" onClick={() => toast(t('toastPlain'))}>
          {t('showToast')}
        </Button>
        <Button
          variant="outline"
          onClick={() => toast(t('toastUndo'), { onUndo: () => toast(t('toastUndone')) })}
        >
          {t('showUndoToast')}
        </Button>
      </KitDemo>
      <KitDemo title={t('dialog')}>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline">{t('openDialog')}</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{t('dialogTitle')}</DialogTitle>
              <DialogDescription>{t('dialogDescription')}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline">{t('dialogCancel')}</Button>
              </DialogClose>
              <DialogClose asChild>
                <Button>{t('dialogConfirm')}</Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </KitDemo>
      <KitDemo title={t('sheet')}>
        <Sheet>
          <SheetTrigger asChild>
            <Button variant="outline">{t('openSheet')}</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>{t('sheetTitle')}</SheetTitle>
              <SheetDescription>{t('sheetDescription')}</SheetDescription>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      </KitDemo>
      <KitDemo title={t('switch')} className="items-center">
        <Switch id="kit-switch" defaultChecked />
        <Label htmlFor="kit-switch">{t('switchLabel')}</Label>
      </KitDemo>
      <KitDemo title={t('chips')}>
        <ChipGroup label={t('chipGroup')} defaultValue={['documents']}>
          <Chip value="documents">{t('chipDocuments')}</Chip>
          <Chip value="finance">{t('chipFinance')}</Chip>
          <Chip value="travel">{t('chipTravel')}</Chip>
        </ChipGroup>
      </KitDemo>
      <KitDemo title={t('segmented')}>
        <SegmentedControl
          label={t('segmentedLabel')}
          defaultValue="month"
          options={[
            { value: 'month', label: t('segmentMonth') },
            { value: 'year', label: t('segmentYear') },
            { value: 'week', label: t('segmentWeek') },
          ]}
        />
      </KitDemo>
      <KitDemo title={t('addMenu')}>
        <QueryClientProvider client={client}>
          <AddMenu>
            <Button>{t('addButton')}</Button>
          </AddMenu>
        </QueryClientProvider>
      </KitDemo>
    </KitSection>
  );
}
