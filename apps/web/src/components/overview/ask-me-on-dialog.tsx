'use client';

import { askAgainDefaultDay, dayOfIso, isoDayOf, snoozeWindow } from '@omniva/domain-rules';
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
import { useDayWording } from '@/components/ui/use-day-wording';
import { useWorkspaceToday } from './use-workspace-today';

/**
 * "Ask me on…": a small dialog to choose the day the user is asked about a renewal again. The day
 * must come after today in the workspace's time zone and no later than the renewal itself, so the
 * question is never put off past the date it is about (spec D57). It starts on the day before.
 * A renewal that is today or has passed has no day left to ask on, so it offers nothing.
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
  const dates = useDayWording(today);
  const fieldId = useId();
  const hintId = useId();
  const [isOpen, setIsOpen] = useState(false);
  const [chosen, setChosen] = useState<string>();
  const keyDate = { precision: 'exact', day: dayOfIso(decision.date) } as const;
  const window = snoozeWindow(keyDate, today);
  const defaultDay = askAgainDefaultDay(keyDate, today);
  if (window === undefined || defaultDay === undefined) return null;
  const earliest = isoDayOf(window.earliest);
  const latest = isoDayOf(window.latest);
  const day = chosen ?? isoDayOf(defaultDay);
  const isChosenDayAllowed = day >= earliest && day <= latest;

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
            if (!isChosenDayAllowed) return;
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
              min={earliest}
              max={latest}
              value={day}
              aria-describedby={hintId}
              onChange={(event) => {
                setChosen(event.target.value);
              }}
            />
            <p id={hintId} className="text-secondary text-muted-foreground">
              {t('dayHint', { date: dates.long(latest) })}
            </p>
          </div>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline">{t('cancel')}</Button>
            </DialogClose>
            <Button type="submit" disabled={isBusy || !isChosenDayAllowed}>
              {t('submit')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
