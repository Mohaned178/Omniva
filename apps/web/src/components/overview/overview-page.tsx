'use client';

import { AreaCards } from './area-cards';
import { ComingUp } from './coming-up';
import { DecisionSlot } from './decision-slot';
import { InboxNudge } from './inbox-nudge';
import { NextDays } from './next-days';
import { OverviewHeader } from './overview-header';
import { WhatChanged } from './what-changed';

/**
 * Where a signed-in user lands (frontend plan §4, Figma "Overview"): the date and a greeting that
 * says what needs them, then two columns. On the left the decision card, the Inbox nudge when
 * captures have waited, Coming up, and what changed; on the right the next fortnight and the areas. Each card loads and fails on its own,
 * so one failing request never blanks the page. A phone stacks them in that order.
 */
export function OverviewPage() {
  return (
    <div className="space-y-4 md:space-y-7">
      <OverviewHeader />
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,672fr)_minmax(0,400fr)]">
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-6">
          <DecisionSlot />
          <InboxNudge />
          <ComingUp />
          <WhatChanged />
        </div>
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 md:gap-6">
          <NextDays />
          <AreaCards />
        </div>
      </div>
    </div>
  );
}
