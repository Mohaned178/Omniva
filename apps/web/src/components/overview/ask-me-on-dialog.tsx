'use client';

import { addCalendarDays, isoDayOf } from '@omniva/domain-rules';
import type { OverviewDecision } from '@omniva/schemas';
import { useTranslations } from 'next-intl';
import { useId, useState, type ReactNode } from 'react';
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
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useWorkspaceToday } from './use-workspace-today';

/** The day offered first: a week on, as "Snooze for a week" does. */
const DEFAULT_ASK_AGAIN_DAYS = 7;

/**
 * "Ask me on…": a small dialog to choose the day the user is asked about a renewal again. The day
 * must come after today in the workspace's time zone, which is what the API requires of a snooze.
 */
export function AskMeOnDialog({
  decision,
  isBusy,
  onChoose,
  children,
}: {
  readonly decision: OverviewDecision;
  readonly isBusy: boolean;
  readonly onChoose: (day: string) => void;
  /** The button that opens it. */
  readonly children: ReactNode;
}) {
  const t = useTranslations('overview.decision.askMeOn');
  const { today } = useWorkspaceToday();
  const fieldId = useId();
  const tomorrow = isoDayOf(addCalendarDays(today, 1));
  const [isOpen, setIsOpen] = useState(false);
  const [day, setDay] = useState(() => isoDayOf(addCalendarDays(today, DEFAULT_ASK_AGAIN_DAYS)));
  const isChosenDayAhead = day >= tomorrow;

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description', { title: decision.recordTitle })}</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (!isChosenDayAhead) return;
            setIsOpen(false);
            onChoose(day);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor={fieldId}>{t('day')}</Label>
            <Input
              id={fieldId}
              type="date"
              required
              min={tomorrow}
              value={day}
              onChange={(event) => {
                setDay(event.target.value);
              }}
            />
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('cancel')}</Button>
            </DialogClose>
            <Button type="submit" disabled={isBusy || !isChosenDayAhead}>
              {t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
