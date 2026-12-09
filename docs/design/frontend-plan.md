# Omniva frontend plan: building the riso design

**Status:** Proposal for the product owner, 1 December 2026. A completeness audit was added on 2 December 2026 (see "Coverage check"). Nothing here is built yet beyond what "Where we are" lists.
**Read with:** `docs/design/visual-direction.md` (the chosen look and what was rejected), ADR 0022 (riso direction), ADR 0003 (money is expected, never paid), the spec `docs/specs/0001-omniva-mvp.md`, `GLOSSARY.md`.
**How to use it:**
- **The owner** reads sections 1, 5, 6 and 7, and the "Coverage check".
- **Coding agents** follow sections 2 to 4, 6 and 8 and the appendices, one small pull request at a time.

All names, dates and amounts in this plan are invented examples.

---

## Where we are

**6 December 2026: Figma is the design.** The owner chose the Figma file "Omniva — App pages" (https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym) over the `.dc.html` mockups. Where this plan says "mockup", read the Figma frame named in the PR's sub-issue (parent issue #73). ADR 0022's update lists the visual changes. Figma also added things the spec did not cover. **D09 settled them on 7 December 2026:** the Overview search box is the existing search (story 127, T25); the Calendar gets a filter by kind of entry (Events, Key dates or both), added to story 126 beside the area chips and Type filter; the 12-week strip on area cards is kept and now has story 149. **The owner declined** the "This month" card, the Calendar's Week and List views and trips shown as one bar across days. They are not built. The Calendar has only the Month view for now.


Done on branch `design/00-riso-theme` (D00, #74):

- **ADR 0022.** The riso colours in `apps/web/src/app/globals.css`, with Productivity's ink set to burgundy `#914E72`. The two fonts, loaded by `next/font` from Omniva's own server.
- **Restyled shared pieces:** button, badge, card, input, select, textarea, label, form alert, focused heading. A field-styles helper and the `lift` and `halftone` utilities. `lift` already respects "reduce motion".
- **The app frame:** a 248px left sidebar on tablet and desktop, with logo, main items with icons, "Your areas" with ink squares, Settings, the signed-in email and Sign out. On phone it is a sideways-scrolling bottom bar.

**Still missing:**
- Every page has its old plain layout, and the Overview is a simple list.
- The phone bar is not yet the 5-slot bar the owner chose.
- The home-screen icon and its colours are still the old ones.

**Mockup features left out by the owner** (not in the spec): the Money ahead chart, the in-app digest card, the area page's "Expected each month", and the form's type chooser chips.

The fifth, Settings "Download my data", **is in the spec** (story L137, the full export). Its button arrives with ticket T33 (#34), not before.

---

## 1. What the user should feel

The product definition says people should feel **"informed, prepared, and in control"**. The two proofs a user should feel are **"nothing important slips"** and **"anything can be found in seconds, with everything related to it"** (M1.2).

In the owner's chosen look, that means:

- **Calm, like a well-kept paper notebook.** The screen is warm cream paper and nothing shouts. One thing on each screen asks for you; everything else waits its turn.
- **Rich, not bare.** In the mockup rounds the owner rejected screens that were too simple, because they looked unfinished. Texture, small illustrations and a bold heading font carry the personality, not more boxes.
- **Trusted.** Omniva says what it did and lets you undo it. It never pretends something was paid, cancelled or renewed.
- **Done, then away.** Success is a short visit that answers "what needs me?". Time spent in the app is not the goal (M8.4).

---

## 2. Rules for every screen

From `visual-direction.md` sections 3 to 8, the approved documents and `CODING_STANDARDS.md` §10. Every pull request is checked against them. Section 8 adds the cross-cutting detail.

| Rule | What it means on screen |
|---|---|
| **One loud element per screen** | Usually the teal decision card or the main button. Everything else uses quiet inks. |
| **Teal means "you can press it"** | Teal is for buttons, links and selected states only, never decoration. Teal links on cream use the darker teal `#006A70`. |
| **Bright inks are fills, never text** | Text uses the ink's "deep" shade. Components use CSS variables, never raw hex values. |
| **Avoid** | Gradients, emoji, more than two bright inks touching, large blocks of fluorescent pink, pure black (ink is `#2B2620`). Soft blurry shadows. Shadows are solid ink offsets: 5px on cards, 3px on rows and buttons (6 December); hover is a 2px lift. |
| **Shape** | 2px ink outlines on cards, buttons, inputs and pills. Corner rounding: cards 20 to 24px, buttons and inputs 12 to 14px, pills fully round. |
| **Type** | Headings in Bricolage Grotesque 800 with tight letter-spacing. Sizes:<br>• page titles 44 to 46px<br>• card titles 20 to 22px<br>• public home hero 72px<br>Body in Plus Jakarta Sans:<br>• body text 15px<br>• secondary text 13 to 14px<br>• small uppercase labels 11 to 12px, weight 800, 0.1em spacing<br>One accent word in a heading may be teal or an area's deep ink. |
| **Texture** | Cream paper with a faint paper grain everywhere (6 December: grain replaces the earlier dot pattern). White halftone dots on ink fills appear only on the decision card and tinted area cards, and **never behind small text** (white on teal is only 4.6:1). |
| **Status never by colour alone** | Every status pill has a word **and** an icon: Soon (clock), Passed, Overdue or Decide now (alert), Done or Good (tick), Later (calendar). "Soon" means within 14 days, matching Figma and the Overview's Next 14 days strip (owner's choice, 9 Dec). |
| **Glossary words** | "Overdue" is only for a Task. A date that has gone by is "passed"; a passport that has run out is "expired". Lifecycle pills use the app's existing words ("Owned", not the mockup's "In use"). Users see "Important dates", "Recurring", "Costs", "Inbox", "People", "Plan", "At a glance". Internal names (Item, Obligation, Money record) never appear. |
| **Ask, never assume** | No screen says "paid", "cancelled" or "renewed" unless the user said so. A cancellation shows as **Ending** until the user confirms it has ended. |
| **Money is "expected"** | Projected amounts read "€14 expected". No green "paid" ticks. Converted totals say "about" and name the rate. |
| **Automatic changes are shown and undoable** | Anything Omniva did is labelled "by Omniva" and has Undo. |
| **Reminder defaults are visible and editable** | Wherever a date is set, the suggested reminder is shown in words and can be changed right there. |
| **Calm** | No streaks, scores, percentage bars, effort badges, red growing counters or guilt wording (J2.2 rejected completeness scores). Counts are quiet (sunflower Inbox count, not red). |
| **Accessible (WCAG 2.2 AA)** | Targets at least 44px. Ink focus ring (sunflower falls short of 3:1 on cream). Full keyboard use; nothing that works only by dragging; "reduce motion" respected. Details in section 8. |
| **Ready for Arabic** | Start/end spacing (`ms-`, `pe-`, `start-`), never left/right. Arrows and chevrons flip in right-to-left. Every string lives in `messages/en.json`. |
| **Server shows no personal data** | Pages fetch data in the browser through the API (ADR 0019). |

---

## 3. Foundation still missing

Shared pieces live in `apps/web/src/components/ui/` and a new `components/art/` for illustrations. They are built before the pages that use them.

The spec names shadcn/ui on Radix, but no Radix package is installed yet. Dialog, sheet, switch, toggle group and toast come in through shadcn and are restyled riso.

| Group | Pieces | Notes |
|---|---|---|
| **0. Tokens and type** | Missing colour tokens:<br>• soft divider `#E4D9C4`<br>• weekend shades `#F1E8D6` and `#F7F0E2`<br>• selected-day tint `#EAF5F4`<br>• row hover `#F8F2E6`<br>• a second halftone for tinted cards (white dots at 50%, 7px apart)<br>A type scale with the sizes in section 2. Font weights trimmed to those used. | Tokens, fonts and the main palette are already done. |
| **A. Marks and labels** | Status pill (tone + icon + words), replacing `badge.tsx` uses. Lifecycle pill (Owned, Disposed, Active, Ending, Ended, Expired, Valid, Open, Done, Upcoming, In progress, Past, Archived). Area mark: ink square, plus a 44px tile with the area's letter or icon. Page header: small label, title with an optional accent word, a line of text, an actions slot and breadcrumbs. It keeps `focused-heading.tsx`, which moves focus to the title so a screen reader announces the new page. Notice strip: icon + words + one action, for the delivery problem, the time zone prompt and later T29's reset warning. | Icons: **lucide-react** (the shadcn default, same stroke style as the mockups). The hand-drawn paths in `app/nav-icons.tsx` move to it. |
| **B. Lists and dates** | Record row: area tile, title, second line, date, status pill, amount, reminder. A table row on desktop, a stacked card on phone. Date tile (MAR / 18 in the area tint). Section card (heading row + action link). File tile (PDF/JPG tag, with "Checking for malware…" and "Rejected" states). | One row is used for area lists, Recurring, search results (T25), the Inbox and the Overview's Coming up. |
| **C. Actions and feedback** | Undo toast (polite announcement; stays at least 10 seconds; pauses on hover or focus; never takes focus). Dialog. Sheet (the phone "More" panel). Switch. Chip group (buttons that stay pressed). Segmented control (the cycle: Month / Year / Week; the Calendar has no view switcher, only Month, for now). Add menu. | Undo appears only where an undo action exists: automatic changes, archive, withdrawing a cancellation, reopening a task. Elsewhere the toast is a plain confirmation. The same change also appears in "What changed" and Activity, so the toast's time limit is never the only way to undo. |
| **D. Time** | History timeline (dot for "you" or "Omniva", text, time, Undo). 14-day strip (circle = event, diamond = key date, today ink-filled, weekends shaded). Month grid. | Shape **and** colour show the kind of entry. |
| **E. States** | Empty state (small illustration, one plain line on what goes here, one direct action), following NN/g's three guidelines. Loading placeholder in the page's own shape (no shimmer when motion is reduced), replacing `records/query-status.tsx`. Error state (calm words + "Try again"). A riso **404 page** (`not-found.tsx`) and **error pages** (`error.tsx`, `global-error.tsx`). A **"Skip to content"** link in the app frame. Branded loading and "unavailable" states for the shell. | The public site already has a skip link; the app has none. Today there is no 404 or error page. |
| **F. Illustration kit** | Overprint SVG shapes: two or three inks with multiply blending, plus a slightly offset outline. Covers: logo, decision card, one shape per area (passport, car, card, coin, house, checklist, plane, people), envelope (verify email), sign-in poster, empty Inbox, 404. | Decorative and hidden from screen readers. A custom riso icon set and one illustration per Type come later (Phase 6). |
| **G. Shell** | The sidebar and phone bar the owner decided (Q1, Q2); see "App frame" in section 4. | |
| **H. Design kit page** | A development-only page showing every piece above with invented data, with a right-to-left switch to check Arabic readiness. | Not built into production. |
| **I. Home-screen app** | `app/manifest.ts` still has the old colours (`theme_color #1f7a7a`, `background_color #f5efe0`) and old icons. New icons come from the overprint logo (teal and sunflower circles): 192 and 512px, a maskable 512px with a safe margin, the 180px Apple icon and a favicon. Theme and background become paper `#F5EFE3`. | Story F67. Quick add stays the start page. |

**Data the new layouts need** (small additions to existing API answers, as `/v1` allows):

- Attention items need their **area** and **expected amount**, for the area-tinted thumbnail and "€412 expected".
- The Overview's recent changes need the **id that Undo uses**. The alternative is to read the first few entries from the Activity endpoint.
- Area list rows need each record's **next date, amount per cycle and reminder**. Check this against the current records list first.

Each addition gets a Seam 1 test, and the existing isolation tests must still pass.

---

## 4. Page by page

Every page also meets the "Definition of done" in section 8. Each page lists its **Files**, the **spec stories** it carries, and later tickets that add to it. Appendix B maps every story to its page.

### App frame: sidebar, phone bar and notices (decided by the owner, Q1 and Q2)

- **Mockup:** the sidebar shows Overview, Inbox (with a count) and Calendar, then "Your areas" with ink squares and counts, then Settings with the user's initial at the bottom.
- **Now:** six main items (adding Quick add, Recurring and Activity); the signed-in email and Sign out at the bottom. On phone, all fifteen links sit in one sideways-scrolling bar.

**Sidebar on tablet and desktop:**
- A teal **Add** button at the top. It opens a small menu: **Quick add** (to the Inbox) and **New record…**, which lists Types grouped by area.
- Main items: Overview, Inbox (quiet sunflower count), Calendar, Recurring.
- "Your areas", each with its ink square and record count. The **General area** appears here once it has records (story C32).
- At the bottom: Activity, Settings (with the user's initial), the signed-in email and Sign out.
- On short screens the areas scroll and the bottom stays pinned.
- After T25: a search field under Add (Ctrl K / Cmd K).

**Phone bar:** five slots: **Overview, Calendar, Add (teal, centre), Inbox, More**.
- "More" opens a sheet with the areas, Recurring, Activity, Settings, the signed-in email and Sign out. After T25 it also holds search and saved views.
- The bar respects the phone's safe area at the bottom. Pages get enough bottom padding that the bar never covers a focused field (WCAG 2.4.11).

**Notices:**
- The **delivery problem** banner (`settings/delivery-problem-notice.tsx`) and the **time zone prompt** (`settings/time-zone-prompt.tsx`) stay at the top of every app page. They use the new notice strip.
- Later, T29 adds a third notice: "A second-factor reset was requested. It completes on 5 Dec. Cancel it."

**Stories:** A4 (sign-in required), D53, M144.
**Files:** `components/app/app-shell.tsx`, `app-nav.tsx`, `nav-icons.tsx`, `use-current-session.ts`, `settings/delivery-problem-notice.tsx`, `settings/time-zone-prompt.tsx`, `app/app/layout.tsx`.

### Overview (`/app`), mockup `overview-chosen.dc.html`

- **Mockup:** the date line; a greeting with a teal accent word ("Good morning. **One decision**, two renewals."); Search ("Ctrl K") and Add; the **decision card** ("Needs your decision", three buttons, then a confirmation with Undo); ~~the digest card~~ (left out); **Next 14 days** (legend, strip and the next four dated entries listed underneath, "Open calendar"); **Coming up** ("sorted by date", riso thumbnails, status pills); ~~Money ahead~~ (left out); **Your areas** ("Rearrange", tinted cards with letter tile, count, next date and a 12-week strip); **What changed** (you/Omniva dot, text with the record named, time, "automatic", Undo).
- **Now:** headings with plain lists. They show the attention list (upcoming dates with "Reminder sent by email", Handled and "Snooze for a week"; dates to find with "Add it"), overdue tasks, expiring items, area cards with Earlier / Later / Hide and a hidden-areas list, and recent changes.

**Change:** a 5-column grid (3 + 2) on desktop that stacks on phone, in this order:

1. **Date line and greeting.** Counts come from real data. Morning or evening follows the workspace time zone. In a quiet week it reads "Nothing needs you this week."
2. **Decision card.** It shows the single most pressing item, using actions that already exist:
   - **Upcoming renewal:** **Keep it** (handled), **Cancel it** (starts a cancellation: Ending plus a Task), or **Ask me on…** (snooze to a chosen day).
   - **Ending commitment:** **Yes, it has ended** or **Keep it**.
   - **Expired passport or licence:** **Add the new date**.
   - It may show a price change ("Up 12% on a year ago", idea C1).

   A confirmation follows, with Undo where one exists. *The mockup's "3 days overdue" for a subscription changes:* an auto-renewing subscription rolls on by itself, so the card asks **before** the date. "Overdue" is for Tasks only.
3. **Next 14 days** strip, with its key, the next few entries listed underneath, and "Open calendar".
4. **Coming up:** every other attention item as a record row. Each row keeps:
   - "Reminder sent by email" or "Reminder", because a reminder stays here until it is handled (D52);
   - **Handled** and **Snooze**;
   - for overdue Tasks, **Mark done** with Undo through reopen (main session finding; the endpoint exists but no screen calls it);
   - for expiring items, the status pill.

   A gentle **Dates to find** list keeps **Add it** and adds **Make a task to find it** (D44; promised by T06 "once Tasks exist", not built by T21).
5. **Your areas:** only areas the user has used.
   - A **Rearrange** button switches to a mode with Move earlier, Move later and Hide on each card. Hidden areas are listed with "Show again" (I125).
   - Moving works by buttons, never by dragging alone (WCAG 2.5.7).
   - The 12-week strip uses one calendar request for all cards.
6. **What changed:** the last three changes; "by Omniva" with Undo; "See all changes" to Activity.
7. **Inbox nudge (L8, story 146)**: one quiet line, "3 things are waiting in your Inbox. They set no reminders until you sort them.", with the action "Sort them", only when captures have waited a while (three days; Figma 6:6). It sits directly under the decision card.
8. **Search:** a box in the header once T25 lands ("Search your records", Ctrl K; story 127). There is **no "This month" card**: the owner declined it on 7 December 2026 (money is shown on Recurring only).

**Stories:** B27, D44, D46, D52, D55, D57, H3 105, H6 116, I124, I125, I127, K132, K133, F146, I149.
**Files:** split `components/overview/overview-page.tsx` into `decision-card.tsx`, `next-days-strip.tsx`, `coming-up.tsx`, `area-cards.tsx`, `recent-changes.tsx`. Reuse the logic in `key-dates/attention-list.tsx`, `overview/rearranged-areas.ts`, `overview/use-day-words.ts` and `overview-queries.ts`.

### Calendar (`/app/calendar`), mockup `app/Calendar.dc.html`

- **Mockup:**
  - the line "Events and key dates, all areas"; the month as title; previous / Today / next; Add;
  - area chips ("All areas" plus one per area, with ink squares) and a Type filter;
  - a Monday-first grid with shaded weekends, dimmed days from other months and today's number circled. The selected day has a teal inner outline. Every day is a button whose name reads "Tue 5 December, 2 items".
  - **Events** are solid ink tags (with a time when timed); **key dates** are dashed tint tags with a diamond;
  - a **selected-day panel** with "Nothing on this day. Enjoy it.", or cards showing kind ("Event" / "Key date"), title, detail, reminder and "Open record";
  - a **"How to read it"** key: "Event: something you attend", "Key date: a renewal, expiry or deadline", "Colours follow the area. Weekends are shaded."
- **Now:** month buttons, two dropdowns and a day-by-day list.
- **Change:** as drawn. Area chips replace the module dropdown and are 44px high. The Type filter stays (I126). A third filter, **kind of entry** (Events, Key dates or both), is added to story 126 (D09, owner approved 7 December 2026); Figma draws it as the "Events and key dates" dropdown.
- **Not built (owner declined, 7 December 2026):** the Week and List views (the Calendar has only Month, so no view switcher) and trips drawn as one bar across their days. A Trip shows on its dates like any other entry.
- **Phone:** the default is an **agenda list** under a compact week strip (a 7-column grid with 118px cells does not fit). The chips scroll sideways.
- **Later:** T31 adds trip dates. T33 adds "Show these dates in your own calendar", which leads to Settings, Calendar feed (idea R4).
- **Stories:** I126 (with the kind filter), D42 (month-only dates shown as "sometime in March").
- **Files:** `components/overview/calendar-page.tsx`, split into `month-grid.tsx`, `day-panel.tsx`, `calendar-key.tsx`.

### Area list (`/app/[module]`) and Archived (`/app/[module]/archived`), mockup `app/Area.dc.html`

- **Mockup:** the label "Area"; a tinted header with the area tile; "Archived (2)"; a teal "New subscription" button; summary cards (Next renewal, ~~Expected each month~~, Decide soon "Gym: keep or cancel? Answer now"); "All subscriptions" with a "Filter subscriptions" box and "Sorted by next date"; a table (Name with initial tile and plan line, Next date with pill and "in 2 days", Expected "€14 a month", Reminder "3 days before" or "None", a chevron).
- **Now:** a heading, one button per Type, a plain list, and a "Show archived" link.
- **Change:**
  - The header shows two summary cards (the third is left out). "Decide soon" leads to the decision card's item.
  - One **New…** button opens the area's Types, plus "Make your own type…" (D23) and, after T32, "Import from a spreadsheet".
  - A filter box narrows the list as you type, before T25 search exists.
  - The table uses record rows, **sorted by next date**. Columns depend on the area:
    - Documents: Holder and Expires, with the existing smart views (All, Expiring soon, Without a link, Recently added) as chips. There is no folder tree (H1 89).
    - Assets: warranty status ("Under warranty until Mar 2027").
    - Subscriptions, Finance and Home: expected amount per cycle and reminder.
    - Social: People, with **Me** first.
    - Travel: Trips once T31 lands.
    - Productivity: Tasks, with Mark done.
  - "Archived (n)" leads to the same layout with a quiet header and "Back to …".
  - Each area has its own empty state that explains it and offers one action.
- **Phone:** rows become stacked cards; the summary cards come first.
- **Later:** T25 adds saved smart views as more chips.
- **Stories:** C28, C29, C30, C34, C38, C39, H1 88, H1 89, H2 93, H2 94, H3 101, H4 109, H5 112, H5 114, H6 115.
- **Files:** `records/module-record-list.tsx`, `records/record-rows.tsx`, `records/use-type-wording.ts`, `documents/document-list.tsx`, `documents/document-queries.ts`, `app/app/[module]/page.tsx`, `[module]/archived/page.tsx`.

### Record page (`/app/records/[id]`), mockup `app/Record.dc.html`

- **Mockup:**
  - breadcrumbs ("Assets / Toyota Corolla") and an illustrated header with type and state pills, Edit and Archive;
  - **Important dates** as date tiles, with reminders in words, "€412 expected" and a status pill;
  - **Details** in two columns;
  - **History** timeline, with Undo on Omniva's changes;
  - **Files** as tiles, with "Add file";
  - **Connected** ("Everything linked to this car, in one place."), with tiles showing area and date, and "Connect something".
- **Now:** one long column. It holds: header (type and state, Archived badge, Edit, Archive / Unarchive, the "Me" note); details; costs; coverage; recurring; item sections; holder; links (with the "unmade links" notice); files; history.

**Change:** two columns on desktop.
- **Main column:** Important dates; Details, including tags and custom fields (D17); **Costs** ("Upcoming costs" and "What it has cost", with what is included and what is projected, under an "At a glance" heading); **Recurring** (cycle, price history and "New price", "How to cancel", Start cancelling / "Yes, it has ended" / "Keep it"); **Item sections** (warranty status, upkeep log with costs, claims with reference and follow-up date, disposal with sale price, and the disposal's question about each linked commitment); **History**.
- **Side column:** **Connected**, both directions, with the relationship in words, why each suggestion was made, remove link, and open Tasks with Mark done. Also **Possibly covered by** and **Overlapping cover** (always "check your policy"), **Holder** for identity documents, and **Files** (preview, download, "Download all" as the claim or trip pack, scanning states).
- **Phone:** stacks in this order: header, Important dates, Connected, Files, then the rest. A row of "Jump to" chips at the top keeps every section one tap away (H2 96 "one page answers every question").
- **Kept:** the notice when a confirmed link could not be made (`?unmadeLinks=1`); "This is you" on Me; Unarchive with Undo; Edit.
- **Later:** T30 adds **Delete**, which first shows the linked records in a dialog. T31 adds the trip variant. T15 marks sensitive fields (document and policy numbers) with a small lock and "Extra encryption". It must not suggest end-to-end encryption.
- **Stories:** C33, C34, C35, C38, C40, D46, D47, D55, D56, G78, G79, G82, G83, G84, H1 85, H1 86, H1 87, H1 90, H2 92, H2 94, H2 95, H2 96, H2 97, H2 98, H2 99, H2 100, H3 104, H3 105, H3 106, H4 107, H4 111, H5 113, J130, J131, K134.
- **Files:** `records/record-page.tsx`, `records/record-queries.ts`, and the sections in `assets/` (record-item, item-warranty, item-upkeep, item-claims, item-disposal, item-connections, calendar-day), `costs/`, `cover/`, `recurring/` (record-recurring, record-price-history, record-cancellation, how-to-cancel), `links/` (record-links-section, use-relationship-words), `files/` (record-files, file-preview, use-file-size-text) and `people/holder-section.tsx`.

### New and edit record form (`/app/records/new/[typeKey]`, `/app/records/[id]/edit`), mockup `app/RecordForm.dc.html`

- **Mockup:**
  - breadcrumbs, "Add a subscription", "Only the name is required. Everything else can wait.", and ~~Type chips~~ (left out);
  - **The basics:** Name *, Cost, Currency, "Every Month / Year / Week", with "Used to show what is expected. Omniva never marks anything as paid.";
  - **Dates and reminders:** Next renewal; "Remind me: 3 days before (suggested) / 1 week before / On the day / No reminder"; the reason "Suggested for subscriptions: 3 days before… You can change it any time."; Free trial ends (optional) with an implausible-date message;
  - **Extras:** Notes, and a file drop ("PDF or image, up to 20 MB. Scanned for safety first.");
  - Save and Cancel;
  - beside the form: a **Preview** card and "In a hurry?".
- **Now:** a single-column form. It has precision for each date (exact day, month only, date missing), reminder choice, cycle and "renews automatically", date and time with time zone for Events, connection suggestions ("Connect it?"), and the implausible-dates warning with "Save as given".

**Change:**
- Three groups, with a segmented control for the cycle.
- The suggested reminder shown with "(suggested)" and its reason. The reason drops "sent in your daily email" (not in the spec; Q5).
- Every date echoed in plain words as you type ("renews in 3 days", D46). The precision choice is kept (D42, D43).
- Timed Events keep their time and time zone. Tasks keep their due date and recurrence (D58, H6 115).
- The friendly implausible-date message is kept. It does not guess "Did you mean…" (see Coverage check).
- **Connect it?** suggestions in plain words, with "why" (B24, G80).
- **Extras** adds tags and custom fields (D17) and an optional file drop. The drop uploads then attaches (`POST /files`, `/files/{id}/attach`). It shows the real size limit from the API, not the mockup's "20 MB".
- **Preview** sits beside the form on desktop and below it on phone.
- **"In a hurry?"** points to Add.
- **Sorting a Capture** (`?capture=`): the form shows the capture being sorted (its text and files) beside it, so nothing is retyped.
- The type is chosen before the form, from the area's "New…" list or the Add menu.

**Stories:** C28, C29, C33, D42, D43, D45, D46, D47, D58, G80, H3 101, H4 107, H4 110, F69.
**Files:** `records/record-form.tsx`, `record-form-schema.ts`, `field-kind-inputs.ts`, `date-time-field.tsx`, `new-record.tsx`, `edit-record.tsx`, `key-dates/key-date-field.tsx`, `key-dates/reminder-select.tsx`, `key-dates/implausible-dates-warning.tsx`, `key-dates/use-key-date-words.ts`, `recurring/cycle-field.tsx`, `links/connection-suggestion-fields.tsx`, `costs/use-amount-text.ts`.

### Tags and custom fields (gap, PR D17)

- **Found:** T11 built tags and custom fields in the API ("Custom fields and tags on any record, validated"), but the form has no way to add them. The record page shows them only in History.
- **Change:**
  - **Tags:** a tag input in the form's Extras (lower-case words, each kept once), shown as quiet chips on the record and the record row.
  - **Custom fields:** "Add a field" (label and value) in Extras, shown in Details.
  - Custom fields are never Key dates (glossary).
- **Stories:** C33. In spec, so no decision is needed.

### Make your own type, and the General area (gap, PR D23)

- **Found:** T11 built custom types and the General fallback area in the API, but there is **no screen**.
  - A user cannot make "Bicycle" in Assets (C31).
  - The General area is not in the app's area list (`lib/modules.ts`), so its records have no list (C32).
- **Change:**
  - "Make your own type…" in each area's New… menu and in the Add menu. It is a short form: name, which area or General, what kind of thing it is (in plain words, mapped to the building block), its fields, and which of them are important dates, each with a default reminder.
  - The **General** area gets a list page and a sidebar entry once it has records.
- **Stories:** C31, C32. In spec, so no decision is needed. **Check first** how the API names the General area.

### Recurring (`/app/recurring`): no mockup

- **Now:** intro, totals (each month, each year, counting, left out, approximate, conversion), "By area", "Renewals" timeline, and the "What are you paying for?" checklist.
- **Change:** the area-page pattern.
  - A header.
  - **"At a glance"** totals for **each month** and **each year**, marked "expected". They say "about" and show the rate when amounts were converted. A line explains what is left out ("2 commitments are left out until they have a price and a cycle").
  - **"By area"** as tinted chips.
  - **Renewals** as record rows sorted by date, showing "Ending" and "No price yet".
  - The **checklist** as a grid of letter tiles (names only, no prices).
- No open ticket rebuilds this page.
- **Stories:** H3 101, H3 102, H3 103, H4 108, H4 109, H4 110, H5 114, J130, J131.
- **Files:** `components/recurring/*` (recurring-page, recurring-totals, recurring-by-area, renewal-timeline, subscription-checklist, use-cycle-words, use-subtotal-text, renewing-cost-of).

### Inbox (`/app/inbox`): no mockup

- **Now:** intro, a list of captures with files, "Likely for" and "Likely date" hints, and "Sort into" (choose a kind of record, then Sort), plus "Quick add".
- **Change:**
  - One card per Capture, with file thumbnails, a "Forwarded email" or "Added here" tag, the hints and **Sort into…**.
  - The intro line stays ("They set no reminders, calendar entries or totals until you sort them", F70).
  - Empty: an illustration and "Your Inbox is clear."
- **Sequence:** T24 (#25) adds suggestions and duplicate merging here. **Restyle inside T24 or straight after, never just before** (PR D22 only if T24 did not).
- **Stories:** F69, F70, F72, and after T24: F75, F76.
- **Files:** `components/capture/inbox-page.tsx`, `capture-queries.ts`.

### Quick add (`/app/capture`): no mockup, phone first

- **Now:** "What do you want to remember?", Take a photo, Add a file (with upload progress), "Link to… (optional)", "Is there a date? (optional)", Add to Inbox, then "Added to your Inbox" and "Open the Inbox".
- **Change:**
  - A large text box. **Take a photo** is the main button on phone (camera, F66), with **Add a file** beside it.
  - The two optional hints fold under "Add a hint" (F68).
  - After saving, a toast says "Added to your Inbox", with "Open the Inbox".
  - It is the home-screen start page (F67).
- **Later:** L9 date spotting (story 147, PR D28).
- **Stories:** F65, F66, F67, F68, F69.
- **Files:** `components/capture/capture-page.tsx`.

### Activity (`/app/activity`): no mockup

- **Change:** the history timeline at page size, grouped by day.
  - "by Omniva" changes show the Omniva dot and **Undo**.
  - When Undo is refused: "That change can't be undone any more. The record was changed after it."
  - The intro line stays.
  - It records changes, never views (K135).
- **Later:** T30 shows deleted records as "A record was deleted". T32 shows an import as one entry with "Undo this import".
- **Stories:** K132, K133, K135, D55.
- **Files:** `components/activity/activity-page.tsx`, `activity-queries.ts`.

### Settings (`/app/settings`), mockup `app/Settings.dc.html`

- **Mockup:**
  - the title and "How and when Omniva gets in touch, and your account.";
  - a section menu (Notifications, Email delivery, Time zone, Account, Your data);
  - **Notifications:** "Calm by default…"; ~~Daily reminder email 08:00~~; Weekly digest with day and time; Quiet hours "22:00 to 07:00"; a "Suggestions in the digest" switch ("At most two… Never more.");
  - **Email delivery:** "Emails are arriving", the address, ~~"Last delivered today at 08:00"~~, and "Send a test email";
  - **Time zone:** a picker and "Your browser says Europe/Lisbon too.";
  - **Account:** Email, verified, Change; Password, "Last changed…", Change; Sign out on this device;
  - **Your data:** Download my data, Delete account.
- **Now:** one form (time zone with "Use this device's time zone", quiet hours, main currency) and an Email section (address, test notification and its results).

**Change now (PR D18):** the **frame**, a section menu on desktop and stacked sections on phone, holding today's sections:
- **Notifications:** the "Calm by default" line; quiet hours with a moon icon. Urgent reminders arrive directly; others wait for the digest (D48, D50).
- **Time zone and money:** time zone, with the device suggestion; main currency (C41).
- **Email delivery:** "Emails are getting through" or the problem; the test notification (D51, D53).
- **Email forwarding** (*gap*): T23 built the private forwarding address and verified senders, but **no screen exists**.
  - Show the address with Copy.
  - "Make a new address" warns that the old one stops working.
  - Verified senders: list, add (a verification email is sent), and remove (F71, F73, F74).
- **Account:** the email address and Sign out.

**Added by tickets into the frame:**
- **T27:** digest cadence, the quiet-week line switch and the suggestions switch.
- **T29:** Security (two-factor, passkeys, recovery codes, devices, Security log, change email or password).
- **T33:** Your data (Download my data) and Calendar feed.
- **T32:** "Import from a spreadsheet" link.
- **T30:** Delete account.

**Left out:** the "Daily reminder email" row and a digest day or time picker (not in the spec; Q5); "Last delivered" (the API does not report it).
**Stories:** C41, D48, D49, D50, D51, D53, F71, F73, F74, and later A8 to A18, E59, E62, E64, L137, L138.
**Files:** `components/settings/*` (settings-page, notification-times-form, email-delivery-section, settings-queries, currencies, time-zones), plus a new `email-forwarding-section.tsx`.

### Sign in, sign up and verify email (`/sign-in`, `/sign-up`, `/verify-email`), mockup `app/SignIn.dc.html`

- **Mockup:**
  - a teal riso **poster** with the logo, an illustration, "Your whole life, kept in one calm place." and "Documents, renewals, trips and people, with reminders before anything slips.";
  - the **form card:** "Welcome back", "Sign in to see what needs you.", Email, Password, "Forgot it?", Sign in, "New here? Create an account";
  - a **privacy line**.
- **Now:** a plain header with the name, and one column.
- **Change (PR D12):** one shared auth layout for all three pages; the poster is hidden on phone.
  - **Sign up:** "Create your account" in the same card.
  - **Verify email:** an envelope illustration, "Check your inbox" and "Send it again".
  - "Forgot it?" appears only once T29 adds password reset.
  - Coming from a protected page, the sign-in card says "Sign in to continue" (A4).
  - The privacy line stays true: "Stored in the EU. **No routine staff access** to your records" (ADR 0010). It adds "Encrypted per workspace" only once T15 is merged.
- **Sequence:** before T29, so its pages (second step, passkey, forgot password, reset, 72-hour reset, lockout message) use this layout.
- **Stories:** A4, A5, A6, A7.
- **Files:** `app/(auth)/layout.tsx`, `components/auth/*` (sign-in-form, sign-up-form, email-verification, use-auth-error-message, use-enter-app).

### Public site (home, features, how it works, pricing, privacy, FAQ), mockup `app/Landing.dc.html`

- **Mockup:**
  - header: logo; Features, How it works, Pricing, FAQ, Privacy; Sign in; "Get started free";
  - hero: the label "Personal life management", "Never miss the things that matter." with an accent, the sub-line ("…No noise, no streaks."), "Get started free" and "See how it works", and two floating example cards (Coming up; Needs your decision with Keep it / Cancelled);
  - **"One home for every part of life":** 8 area tiles with descriptions;
  - **How it works:** 3 steps;
  - **Private by design:** Stored in the EU, Encrypted per account, No staff browsing;
  - the call to action "Start with one thing you never want to forget.";
  - footer.
- **Change (PRs D25, D26):**
  - Build the home page as drawn. The hero's example cards are **pictures, not working buttons** (D3 rejected an interactive demo).
  - The other five pages share the header, page intro and footer.
  - Story A3 asks for **screenshots and short videos**. Take them from the redesigned app with invented data, replacing `site/screenshot-placeholder.tsx`. Videos are silent, captioned, never autoplay with sound, and are not played when the user asks for reduced motion.
- **Wording fixes:**
  - The Productivity tile uses burgundy, not teal.
  - The Finance tile says "Bills, loans and what is expected", not "taxes" (tax filing is out of scope).
  - "Encrypted, per account" appears only after T15, worded "with a key for your workspace alone", never end-to-end.
  - "No routine staff access", not "No staff browsing".
  - The deletion promise reads "gone from live systems at once and from backups within 14 days" (M142), only after T30.
  - The privacy page keeps "no cookies, no third-party trackers" (M140; T35 adds cookie-free analytics).
- **Stories:** A1, A2, A3, M140, M142.
- **Files:** `app/(public)/*`, `components/site/*` (site-header, site-footer, page-intro, feature-card, feature-grid, screenshot-placeholder).

### Health page (`/health`)

- **What it is:** a technical page showing whether the web app, API, database, Redis and worker are up, for the team and the uptime monitor.
- **Change (PR D24):** a light restyle only. It already uses the shared card and status pills, which get icons; status words stay. No navigation, no personal data.
- **Files:** `app/health/page.tsx`, `components/health/*`.

### 404 and error pages (new, PR D03)

- **404 page:** riso illustration, "We can't find that page", links to Overview (signed in) or Home.
- **Error page:** "Something went wrong on our side. Your records are safe.", with "Try again" and "Go to Overview". It reports to Sentry (T35) without any user content.
- **Record not found:** stays inside the app frame ("This record isn't here. It may have been deleted.").

### Emails (in the API, not the web app)

- **Today:** emails are **plain text**: reminder, email verification, test notification, sender verification. They speak in plain words and link to the record.
- **T27's digest** needs actions on each entry (done, snooze, open), so it likely needs a simple HTML email:
  - cream background, ink text, one teal link per action;
  - a plain-text copy alongside;
  - no images needed to read it;
  - works in dark-mode mail apps.
- **Digest action links** open a web page. It shows the record, or a small confirmation: "Snoozed until Monday", with Undo. This is a new web screen in T27.
- **Q12** asks whether the other emails should match.

### New screens from upcoming tickets (built with the new pieces, so no restyle afterwards)

| Ticket | Screens, sections and messages it adds | Page | Shared pieces |
|---|---|---|---|
| **T15 Encryption (#16)** | No new screen. Sensitive fields (identity document and policy numbers) get a small lock and "Extra encryption" in the form and Details. After T25, a note says they are not searchable. All wording is checked so nothing implies end-to-end encryption. | Form, record | Status pill, field hint |
| **T24 Suggestions (#25)** | On Inbox cards:<br>• "Looks like **Netflix** (same sender as before)", with "Sort into Netflix" or "Not this";<br>• "This may already be in Omniva", with **Compare and merge** or **Keep both**;<br>• a merge dialog comparing values side by side.<br>Never merged silently. Each suggestion says why. Its rules are reused for "Create a trip?". | Inbox | Record row, chip, dialog, toast |
| **T25 Search (#26)** | Search field (Ctrl K / Cmd K) in the sidebar, and in "More" on phone. A results page (`/app/search`) with records and Captures ("In your Inbox"). Each result shows its attachments and linked records, and why it matched ("found through linked: Washing machine"). Filters by area and Type. **Save as smart view**; saved views are listed on the search page, in the sidebar and in "More". A "No matches" state with tips. **Mockup first.** | Shell, new search page, area chips | Record row, chips, empty state |
| **T27 Digest (#28)** | In Settings, Notifications: cadence (weekly, every two weeks, monthly), the "Nothing needs you this week" email switch and the "Suggestions in the digest" switch. The digest email (see Emails). The digest action landing page. | Settings, new landing page | Segmented control, switch, toast |
| **T29 Account security (#30)** | **Sign in:** a second step (authenticator code, "Use a recovery code", "Use a passkey"); "Forgot it?"; the lockout message ("Too many tries. Try again in 15 minutes. We've emailed you."). **Pages:** forgot password, check your email, set a new password; the lost-second-factor request and its **72-hour waiting notice**, shown in-app on every page with **Cancel**. **Settings, Security:** two-factor setup (QR code, typed key, confirm code), **recovery codes** (show once, copy, download, print), passkeys (add, name, remove), devices (sign out one or all), change email or password, and the **Security log** (sign-ins, devices, exports, security changes; only the user sees it). A **"Confirm it's you"** dialog before sensitive actions. | Auth layout, Settings, shell notice | Auth layout, section card, dialog, switch, notice strip, timeline |
| **T30 Deletion (#31)** | **Delete record:** a dialog listing what is linked, saying "Links are removed; the other records stay"; confirmation is needed because it cannot be undone. **Delete account:** confirm it's you, a plain statement of what deletion means (live systems at once, backups within 14 days), an offer to download the data first (after T33), then a public "Your account is deleted" page. Activity shows "A record was deleted". | Record, Settings, Activity, public | Dialog, section card |
| **T31 Trip (#32)** | **"Create a trip?"** on a booking capture in the Inbox. The **Trip page** (record page pattern):<br>• dates and state (Upcoming, In progress, Past);<br>• Bookings as Events, with times and time zones;<br>• Documents that are part of the trip;<br>• **Checks:** each traveller's ID is valid through the trip plus a margin (6 months by default, editable), and a policy covers the dates, or "No travel insurance found";<br>• "Check the official entry requirements for your destination";<br>• trip cost total ("expected" where projected);<br>• **Download trip documents**.<br>Trips also appear in the Travel area, the Calendar and Coming up. **Mockup first.** | Inbox, record, Travel area, Calendar | Status pill, date tile, record row, file tile |
| **T32 Import (#33)** | Reached from area "New…", Settings "Your data" and the first session. Steps:<br>1. Upload CSV or Excel.<br>2. Choose a Type.<br>3. Match columns (each column goes to a field or "Skip").<br>4. **Preview** with errors marked on each row (bad date, implausible date).<br>5. Import.<br>6. Result "Imported 23 records", with **Undo this import**; Activity shows it as one entry. | New import page, Activity | Section cards as steps, record row, toast |
| **T33 Export and feed (#34)** | **Your data:** "Download my data", then confirm it's you, then "Preparing your export. We'll email you." A ready state with the link and its expiry. **Calendar feed:** off by default; a plain note on what leaves Omniva; minimal titles by default, full titles optional; the secret link with Copy; **Replace link** (revokes the old one). | Settings, Calendar link | Switch, segmented control, dialog |
| **T34 First session (#35)** | A one-time flow after the first sign-in:<br>• the **privacy promise**;<br>• "What brought you here?" (What am I paying for? / My car, my things / Getting organized / Upcoming trip / Skip);<br>• **5 to 8 prompts**, one per screen, each asking only the thing and its one key date (exact, month only, or "I don't know"), with the **default reminder shown and editable**, and **Skip**;<br>• connections offered in plain words;<br>• optional document upload ("or add it later from the Inbox");<br>• the spreadsheet import side path;<br>• a test notification (D51);<br>• it lands on the Overview with real dates and only the areas used.<br>A plain "3 of 6" step count is allowed; percentage bars are not. **Mockup first.** | New first-session pages, Overview | Page header, chips, key-date field, reminder select, connection suggestions, checklist, empty state |
| **T35 Production (#36)** | No user screen. Cookie-free analytics on the public site, and no trackers in the app. The error page reports without content. Suggested: a small **"Staging: test data only"** ribbon on staging. | Public, error page | – |

---

## 5. Ideas to make Omniva more useful

These come from research on comparable apps, ranked by the principle order.
- **In spec:** only a design choice.
- **Owner approved, spec first:** the owner said yes on 1 December 2026; the spec is updated (PR D09) before any code.
- **Beyond spec:** needs a decision and a spec change before any code (CLAUDE.md).

*Note on visual-direction §9.6:* it lists seven ideas as "within the spec". Checked one by one, five are design choices, and two are not (B1 and B2 below).

### Trust and control
| # | Idea | Seen in | Tag | Where |
|---|---|---|---|---|
| T1 | **Undo after every reversible action**, in a toast, instead of "Are you sure?" | Mozilla, A List Apart, Matuschak | In spec | Toast; all pages |
| T2 | **"Why am I seeing this?"** under every suggestion and fact | Spec G84, J131 | In spec | Connect it?, coverage, T24 |
| T3 | **No "paid" ticks anywhere** (Monarch marks bills paid; Omniva must not) | Monarch Money | In spec (ADR 0003) | Rules |
| T4 | **"How to cancel" up front** (Rocket Money's top complaint is hard cancelling) | Rocket Money reviews | In spec (H3 105) | Record, Recurring |
| T5 | **Privacy claims only when true**, tied to T15 and T30 | Unverifiable vault claims elsewhere | In spec | Public, auth |

### Reliability
| # | Idea | Seen in | Tag | Where |
|---|---|---|---|---|
| R1 | **Quiet delivery health**: a small line in Settings; the banner only when there is a problem | Spec D53 | In spec | Settings, shell |
| R2 | **Quiet-hours indicator**: a moon with "Quiet until 07:00" in the sidebar footer | visual-direction §9 | In spec | Shell |
| R3 | **Several reminders as editable chips** ("14 days · 3 days before"). Trial apps praise 7, 3 and 1 day reminders with "I cancelled it". | Cancel Alerts; Record mockup | Display in spec. **Changing any Type's default reminders is the owner's call**; until then, keep the current defaults. | Record, form |
| R4 | **Calendar feed offered on the Calendar page** (HomeZada users miss Outlook sync) | HomeZada review | In spec (T33) | Calendar |

### Low effort and calm
| # | Idea | Seen in | Tag | Where |
|---|---|---|---|---|
| L1 | **Sort by next date everywhere** | Bobby | In spec | Lists |
| L2 | **Snooze to a chosen day** ("Ask me Friday") instead of a fixed week; the glossary already defines Snoozed this way | Overview mockup | In spec | Decision card, Coming up |
| L3 | **Empty states that teach and offer one action** | NN/g | In spec | All pages |
| L4 | **"Nothing needs you this week"** on the Overview | Spec E62 | In spec | Overview |
| L5 | **Quick capture box** at the top of the Overview | visual-direction §9 | In spec (placement) | Overview (optional; the Add button already covers it) |
| L6 | **Live plain-language echo** under every date field | Spec D46; Todoist | In spec | Form |
| L7 | **At most two digest suggestions**, switchable off | Spec E60, E64 | In spec (T27) | Digest, Settings |
| L8 | **Inbox nudge on the Overview** ("3 things are waiting in your Inbox. They set no reminders until you sort them.") | visual-direction §9 | In spec (story 146, D09) | Overview (PR D11) |
| L9 | **Date spotting in Quick add**: "renews 14 Dec" is highlighted and offered as the optional date hint. Rule-based, no AI. | Todoist, Fantastical | In spec (story 147, D09) | Quick add (PR D28) |

### Connection
| # | Idea | Seen in | Tag | Where |
|---|---|---|---|---|
| C1 | **Price change on the decision card** ("Up 12% on a year ago") | Spec H3 104, J130 | In spec | Overview |
| C2 | **"Download all" (claim pack, trip pack)** in the record header | Spec H1 90; TripIt | In spec | Record, Trip |
| C3 | **The user's own photo as the record header** instead of the drawing | Sortly, Centriq | In spec (story 148, D09). Needs a small API addition (which file is the cover). | Record (PR D29) |

### Breadth
| # | Idea | Verdict |
|---|---|---|
| B1 | Workspace switcher | **Not now.** There is one personal workspace in the MVP; it comes with shared workspaces (stage 2). |
| B2 | Calendar filters by workspace | **Not now**, for the same reason. |
| B3 | Read an appliance label from a photo (Centriq) | **Not now.** Needs text extraction; AI and document text are out of scope. |
| B4 | Bank linking to find subscriptions (Rocket Money) | **No.** Third-party integrations are out of scope, and bank linking is the main privacy worry in Rocket Money reviews. |

### Rejected because they break the calm rules
Streak counters; "profile 60% complete" bars (J2.2); "You saved €120!" celebrations; red unread counters that keep growing; "We miss you" emails; daily check-in nudges; onboarding checklists with percentages.

---

## 6. Order of work

Small pull requests, each one page or one component group. Each PR is a sub-issue of the "Riso redesign" parent issue (decided, Q3). Branches are named `design/NN-short-slug`. The owner approves each PR from screenshots or the running app. **Review points are in bold.**

### The pull requests

| ID | Pull request | Depends on | Existing browser tests it touches |
|---|---|---|---|
| **Phase 0** | | | |
| D00 | Land the riso theme: commit the branch in small commits; merge `main` (PR #60, forwarding); leave out the unrelated `handbook/` and `omniva-tickets-guide.pdf`; check the deleted `.claude/CLAUDE.md` | – | All (colours only) |
| **Phase 1: foundation** | | | |
| D01 | Group 0: missing tokens, type scale, font weight trim | D00 | – |
| D02 | Group A: icons, status and lifecycle pills, area mark, page header, notice strip | D01 | Any that read badge text |
| D03 | Group E: empty, loading and error states; 404 and error pages; app skip link; shell loading state | D02 | All (loading text) |
| D04 | Groups B and F: record row, date tile, section card, file tile; illustration kit | D02 | – |
| D05 | Group C: toast with Undo (and its provider in `app/providers.tsx`), dialog, sheet, switch, chips, segmented control, Add menu; adds the Radix packages | D02 | – |
| D06 | Group D and H: timeline, 14-day strip, month grid; design kit page with right-to-left switch | D04, D05 | – |
| D07 | Group G: sidebar as decided, 5-slot phone bar with "More" sheet, safe area, bottom padding; a shared test helper that opens "More" on phone | D05 | activity, capture, coverage, money, overview, recurring, reminders, settings, sign-up |
| D08 | Group I: home-screen icons, favicon, manifest colours | D04 | – |
| D09 | Spec update (documents only): add L8, L9 and C3 to the spec and the product definition's decision log | – | – |
| | **Review A** after D00 (screenshots). **Review B** after D06 and D07 (design kit and phone bar in the running app). | | |
| **Phase 2: main pages** | | | |
| D10 | Overview, top half: greeting, decision card, Next 14 days, Coming up, **Mark done** on Tasks, **Make a task to find it** | D06, D07 | overview, key-dates, reminders |
| D11 | Overview, bottom half: Your areas with Rearrange mode, What changed with Undo, quiet week; L8 Inbox nudge if D09 is merged | D10 | overview, activity |
| | **Review C:** the Overview in the running app, desktop and phone. | | |
| D12 | Auth layout: sign in, sign up, verify email | D04 | sign-up |
| D13 | Calendar | D06 | overview (calendar part) |
| D14 | Area list and Archived, including Documents smart views and People | D04 | type-packs, documents, assets, vehicle |
| D15 | Record page | D04, D05, D06 | vehicle, assets, coverage, links, files, money, recurring, activity, documents |
| D16 | New and edit form, file drop, sorting a capture | D05 | vehicle, key-dates, type-packs, links, capture, money |
| D17 | Tags and custom fields (gap, C33) | D16 | type-packs |
| | **Review D:** Record and Form at three sizes. | | |
| **Phase 3: supporting pages** | | | |
| D18 | Settings frame, Email forwarding section (gap), Account | D05 | settings, reminders, money |
| D19 | Quick add | D05 | capture |
| D20 | Recurring | D04 | recurring, coverage |
| D21 | Activity | D06 | activity |
| D22 | Inbox (only if T24 did not restyle it) | D04 | capture |
| D23 | Make your own type, and the General area (gap, C31 and C32) | D16 | type-packs |
| D24 | Health page, light restyle | D02 | – |
| | **Review E:** a phone walk-through of every page. | | |
| **Phase 4: public site** (can run in parallel any time after Phase 1) | | | |
| D25 | Public home page | D04 | public-site |
| D26 | Features, How it works, Pricing, Privacy, FAQ; real screenshots and short videos | D25 and the main pages | public-site |
| | **Review F:** the public site; privacy wording checked against merged tickets. | | |
| **Phase 5: new screens** | | | |
| D27 | Mockup round in the design canvas (no code): Search results, Trip, First session; optionally Import and the digest email | – | – |
| | **Review G:** the owner picks from mockups. Then the tickets, in dependency order (below). | | |
| **Phase 6: approved ideas and polish** | | | |
| D28 | L9 date spotting in Quick add (a rule in the domain-rules package with Seam 2 tests) | D09, D19 | capture |
| D29 | C3 photo as record header (API addition with Seam 1 and isolation tests) | D09, D15 | vehicle |
| D30 | Print styles: record page (claim pack), Recurring, Trip | D15 | – |
| D31 | Later: custom riso icon set; one illustration per Type; dark mode ("riso at night"; only `globals.css` changes) | – | – |

### How tickets run alongside

| Ticket | Can start | Uses | Note |
|---|---|---|---|
| T15 (#16) encryption | **Now** | – | No screens; wording check only |
| T27 (#28) digest | **Now** (email side) | D05, D18 for Settings | Its Settings part lands after D18 |
| T24 (#25) suggestions | After Phase 1 | D04, D05 | **Includes the Inbox restyle** |
| T25 (#26) search | After D10 and the D27 search mockup | D04, D07 | Search field in the sidebar and "More" |
| T29 (#30) security | After D12 | D05, D12, D18 | Large; runs in parallel with Phase 2 and 3 |
| T32 (#33) import | After D16 | D04, D05 | |
| T30 (#31) deletion | After T15, T25 and T29 | D05, D15, D18 | |
| T33 (#34) export and feed | After T29 | D05, D13, D18 | |
| T31 (#32) trip | After T24 and the D27 trip mockup | D15 | |
| T34 (#35) first session | After T31, T32 and the D27 mockup | D16, D10 | |
| T35 (#36) production | Last | D03 | |

---

## 7. Questions for the owner

**Decided by the owner on 1 December 2026:**
- **Q1:** the 5-slot phone bar: Overview, Calendar, Add (teal, centre), Inbox, More.
- **Q2:** the plan's sidebar. Quick add becomes the teal Add button, Recurring stays in the main list, and Activity moves to the bottom beside Settings.
- **Q3:** one "Riso redesign" parent issue, with a sub-issue per PR in section 6.
- **Q11:** add all three ideas to the spec before building them: L9 date spotting in Quick add, L8 the Inbox nudge on the Overview, and C3 the photo as record header.

**Decided by the owner on 2 December 2026:**
- **Q12:** the weekly digest email becomes simple HTML in the riso look (cream background, teal buttons, the Omniva mark), built to work in common email apps, and always sent with a plain-text version.
- **Q13:** create a ticket for story M139 (support access only through the user's time-limited grant, shown in the Security log), ordered after T29 (#30, account security). Until it is merged, the privacy wording stays "no routine staff access".
- **Q14:** search on a phone is a search button in the top bar, next to the logo, on every page. The bottom bar stays at five slots. This overrides the Q14 recommendation in the table below.

Q4–Q10 are still open. Until the owner answers, follow the recommendation.

| # | Question | Recommendation or decision |
|---|---|---|
| Q1 | Phone navigation | **Decided:** 5 slots. "More" holds the areas, Recurring, Activity, Settings, the email and Sign out. |
| Q2 | Sidebar items | **Decided:** Add button at the top; Recurring in the main list; Activity at the bottom beside Settings. |
| Q3 | Tracking | **Decided:** parent issue plus one sub-issue per PR. |
| Q4 | **Which items count as "a decision"** on the decision card? | Three cases: an upcoming renewal inside its reminder window; an Ending commitment waiting for "has it ended?"; an expired passport or licence. One at a time, soonest first. The rest go to "Coming up". |
| Q5 | The mockups show a **"daily reminder email at 08:00"** and a digest **day and time**. The spec has neither. | Leave both out. Revisit if T27 proposes a delivery time. |
| Q6 | **Small API additions** (area and amount on attention items; undo id on recent changes). | Add them in the redesign PR that needs them, as additions only, with Seam 1 tests. |
| Q7 | **Mockups first** for Search results, Trip and First session? | Yes (D27). Inbox, Import and Quick add go straight to screenshots. |
| Q8 | A **development-only design kit page**? | Yes (D06). |
| Q9 | **Automatic screenshot comparison** in CI? | Not now (font rendering makes it flaky). Screenshots for review only, captured by a Playwright script at three sizes. |
| Q10 | Keep the **12-week strip** on area cards? | Yes. Drop it if it slows the page. |
| Q11 | Beyond-spec ideas | **Decided:** L8, L9 and C3 go into the spec first (D09). R3's change to default reminders was not decided: keep the current defaults. |
| Q12 | **Email look.** All emails are plain text today; T27's digest needs action links. | A simple HTML digest in the riso look with a plain-text copy. Keep reminders plain text (most reliable delivery), but give them the same wording style. |
| Q13 | **Support access (story M139)**: "no one at Omniva can read my records unless I grant time-limited support access, shown in my Security log". **No ticket builds the grant screen.** | Keep "no access" (nothing to build) for the beta. Add a ticket for the grant screen (Settings, Security) before public launch, or note the change in the spec. The owner decides. |
| Q14 | **Search on phone.** With 5 slots there is no search slot. | Put search at the top of the "More" sheet and the top of the Overview on phone. |

---

## 8. Cross-cutting rules (every PR)

### Accessibility (WCAG 2.2 AA)

| Topic | Rule |
|---|---|
| Contrast | Text 4.5:1 (large text 3:1); controls and focus rings 3:1 against what is around them. The status pills and area deep inks already pass (visual-direction §3). Check new pairs in the design kit, including text on halftone. |
| Focus ring | 3px ink outline, 2px offset (already in `globals.css`). Sunflower fails 3:1 on cream, so it is not used. Check the ring on the teal decision card, on area tints and next to the ink-filled selected nav item. |
| Not covered | The phone bar and sticky headers never hide the focused element (2.4.11). |
| Targets | At least 44px (the mockups' 40px chips and tiles grow). |
| Keyboard | Everything works by keyboard; tab order follows reading order. The calendar days are buttons. Rearranging uses buttons, not dragging (2.5.7). Dialogs and the "More" sheet trap and return focus. Esc closes them. |
| Screen readers | Each page sets its own title. `FocusedHeading` announces the new page. Toasts and Undo use a polite status message (4.1.3), and Undo is also in "What changed" and Activity, so no time limit applies (2.2.1). Icon-only buttons have labels (Add, previous month). Ink squares and illustrations are hidden. Status pills carry words. |
| Forms | Visible labels; errors in words next to the field and in a summary; nothing asked twice in the first session or import (3.3.7). Sign-in allows paste and password managers, with passkeys and no puzzles (3.3.8, T29). |
| Motion | `lift` already respects "reduce motion". Toasts, sheets and videos do the same. |
| Zoom | Pages reflow at 320px wide and at 200% zoom without sideways scrolling, except inside the calendar grid. |
| Checks | axe on every Seam 3 journey (`e2e/support/accessibility.ts`, WCAG 2.2 AA tags) on phone, tablet and desktop. A keyboard-only pass and a screen-reader spot check on each new page before owner review. |

### Arabic readiness and languages
- Start/end spacing only. Chevrons, "next month" and "back" arrows flip with `rtl:` variants.
- The 14-day strip, month grid and sidebar follow the reading direction. Numbers stay left-to-right inside right-to-left text.
- `app/layout.tsx` hard-codes `dir="ltr"`. When Arabic comes, the direction comes from the locale (out of scope now). The design kit's right-to-left switch catches problems early.
- **All copy in `messages/en.json`:** headings, buttons, aria labels, toasts, empty states, page titles, illustration-free alternatives. No hard-coded strings. Mockup copy is reworded to the glossary before it goes in.
- Dates, numbers and money go through next-intl's formatter (locale-aware). The week starts on Monday, as the owner chose.

### Time zones and dates
- "Today", "in 3 days" and "passed" come from the API, counted in the **workspace time zone**, never from the device clock. The greeting's morning or evening uses the same zone.
- Month-only dates read "sometime in March 2027"; missing dates read "date missing". Timed Events show their own time zone when it differs.
- The time zone prompt stays until a zone is chosen.

### States on every data page
Every page that loads data has a **loading** state in its own shape, an **error** state with "Try again", and an **empty** state that teaches and offers one action. On the Overview each section loads and fails on its own, so one failure never blanks the page. "Record not found" stays inside the frame. Shell states: signing in, and "Omniva can't be reached right now".

| Page | Empty state says |
|---|---|
| Overview | "Nothing needs you this week." |
| Calendar day | "Nothing on this day. Enjoy it." |
| Area | What the area holds, plus "New…" |
| Inbox | "Your Inbox is clear." |
| Activity | "Nothing has changed yet." |
| Search (T25) | "No matches", with tips |
| Files | Add file |
| Connected | "Connect something" |

### Print
The browser's print view of the record page, Recurring and (later) Trip shows white paper, no dot texture, no navigation, ink outlines, and links written out in full (D30). T29's recovery codes print cleanly.

### Performance
- Fonts are self-hosted by `next/font` with `display: swap`. Unused weights are trimmed (body loads 400 to 800 today).
- Illustrations are small inline SVGs. Public-site screenshots use `next/image` with sizes and lazy loading. Videos load only when played.
- The Overview makes at most one calendar request (covering the 14-day strip and the 12-week strips).
- Loading placeholders reserve space so nothing jumps.

### Tests for each PR
- Existing Seam 3 journeys run on phone (Pixel 7), tablet (iPad) and desktop. They change **only** where wording or a step changes in that PR, and assertions are never weakened. The specs each PR touches are listed in the table in section 6.
- **D07 (phone bar):** on the phone project, links that move into "More" need one extra step. These are Activity, Recurring, Settings, the area links, Sign out, and Quick add (now inside Add). They appear in activity, capture, coverage, money, overview, recurring, reminders, settings and sign-up. A shared helper (`openAppLink`) in `e2e/support/` opens "More" or the Add menu first; tablet and desktop are unchanged.
- New behaviour gets a new Seam 3 test: decision card paths, Mark done, Undo toasts, the forwarding section, tags and custom fields, make-your-own-type, phone "More". Any API addition gets a Seam 1 test.
- Each PR adds its pages to a **screenshot script** (Playwright, three sizes, invented data seeded through `e2e/support/api.ts`). The images go in the PR description for the owner.

### Definition of done (every PR)
1. It matches its mockup at desktop width; phone and tablet follow the rules above.
2. Every rule in section 2 holds; no raw hex in components; no hard-coded strings.
3. Loading, error and empty states exist for any new data.
4. Lint, type checks and all three seams pass in CI; axe reports nothing on phone, tablet and desktop.
5. A keyboard-only pass is done; screenshots at three sizes are attached.
6. No left-out mockup feature has crept in, and nothing the page did before is lost (check against Appendix B).
7. `/code-review` shows no hard violations; `graphify update .` has been run.
8. The PR closes its sub-issue. **The owner approves.**

---

## Appendix A: which API each page uses (checked against `apps/api/openapi.json`)

Paths are under `/v1/workspaces/{workspaceId}` unless they start with `/v1/`. A redesign changes how a page looks, never which endpoints it calls, except for the additions in section 3 and the gaps below.

| Page or section | Component folder | Endpoints |
|---|---|---|
| Shell, sign out | `app/` | `GET /v1/session`, `POST /v1/auth/sign-out` |
| Sign up, sign in, verify | `auth/` | `POST /v1/auth/sign-up`, `/sign-in`, `/email-verification` |
| Overview | `overview/`, `key-dates/` | `GET /overview`, `PUT /overview/area-cards`, `GET /key-dates/attention` |
| Calendar | `overview/` | `GET /calendar` |
| Area list, Archived, record, form | `records/` | `GET/POST /records`, `GET/PATCH /records/{id}`, `/history`, `/archive`, `/unarchive`, `GET /types`, `POST /captures/{id}/sort` |
| Reminder on a key date | `key-dates/` | `PUT /records/{id}/key-dates/{fieldKey}/reminder` |
| Costs | `costs/` | `GET /records/{id}/projected-money`, `/cost-of-ownership` |
| Recurring, subscriptions | `recurring/` | `GET /recurring`, `GET/POST /subscriptions/checklist`, `GET /records/{id}/price-history`, `POST /records/{id}/cancellation` (+ `/confirm`, `/withdraw`) |
| Item: warranty, upkeep, claims, disposal | `assets/` | `GET /records/{id}/warranty`, `POST /records/{id}/maintenance`, `/claims`, `GET/POST /records/{id}/disposal`, `POST …/obligations/{id}/ended` |
| Possibly covered by | `cover/` | `GET /records/{id}/coverage` |
| Connected | `links/` | `GET/POST /records/{id}/links`, `DELETE …/links/{linkId}`, `GET /connection-suggestions` |
| Files | `files/` | `GET /records/{id}/files`, `/files.zip`, `GET /files/{id}/download-link`, `/preview-link` |
| Documents area | `documents/` | `GET /documents` |
| Quick add, Inbox | `capture/` | `GET/POST /captures` |
| Activity, Undo | `activity/` | `GET /activity`, `POST /automatic-changes/{id}/undo` |
| Settings | `settings/` | `GET/PUT /settings`, `GET /v1/email-delivery`, `POST /v1/email-delivery/test` |
| Health | `health/` | `GET /v1/health` |

**Endpoints and features with no screen yet (gaps closed by this plan):**
- **Mark done on Tasks.** `POST /records/{id}/done` and `/reopen` have no screen, though T21 promised it; it was tested only at the API. Add "Mark done" (with Undo through reopen) to task rows on the Overview, the record page, the Productivity area and Recurring, with a browser test (D10). In spec, so no decision is needed.
- **Email forwarding.** `/v1/email-forwarding` (address and verified senders, on `main` from T23) has no screen. Covered by D18.
- **Custom types, custom fields, tags and the General area.** T11 built them in the API only; there is no form, builder or list (C31 to C33). Covered by D17 and D23.
- **A task to find a missing date.** Story D44 offers "an optional task to find the date"; T06 left it for Tasks and T21 did not build it. Covered by D10, using `POST /records` plus a link.
- **Possibly unused endpoints.** `GET /records/{id}/occurrences`, `POST /files/{id}/attach` and `GET /v1/workspaces/{id}` have no caller in the web app. `attach` is used by the form's file drop (D16). Check during D15 whether `occurrences` should feed the record's Important dates ("next 3 renewals").

## Appendix B: every user story and where it lives

Status: **Kept** (built now, carried into the redesign), **Gap** (in spec, no screen yet, closed by the named PR), **Ticket** (open ticket, landing page named), **System** (nothing to see beyond a message).

| Stories | What the user sees or does | Page and section | Status |
|---|---|---|---|
| A1–A3 | Home, features, how it works, pricing, privacy, FAQ; screenshots and short videos | Public site | Kept, D25 and D26 (videos are new) |
| A4 | Asked to sign in when opening the app | Shell redirect, sign-in "Sign in to continue" | Kept, D12 |
| A5–A7 | Sign up, verify email, sign in | Auth pages | Kept, D12 |
| A8–A17 | Two-factor, passkeys, recovery codes, reset, 72-hour reset, devices, re-authentication, security notifications, lockout, Security log | Sign-in steps, auth pages, Settings Security, shell notice | Ticket T29 (#30) |
| A18 | Delete account | Settings, public "deleted" page | Ticket T30 (#31) |
| B19–B25, B27 | Privacy promise, trigger, prompts, skip, reminder shown, connections, optional upload, land on Overview | First session pages | Ticket T34 (#35) |
| B26 | Import as a side path | First session, import page | Tickets T32 (#33) and T34 |
| C28–C30 | Create from a Type; home area automatic; appears wherever relevant | Add menu, area "New…", form, Connected, Recurring | Kept, D07, D14, D16 |
| C31 | Make my own Type | Area "New…", Add menu | **Gap**, D23 |
| C32 | General fallback area | Sidebar, General list | **Gap**, D23 |
| C33 | Custom fields and tags | Form Extras, record Details, rows | **Gap**, D17 |
| C34 | Archive | Record header (Undo), Archived list | Kept, D14 and D15 |
| C35 | Lifecycle state | Lifecycle pills on record and rows | Kept, D02 and D15 |
| C36–C37 | Delete a record after seeing links; content gone everywhere | Record dialog, Activity | Ticket T30 (#31) |
| C38–C40 | Me; add People; Holder | Social area, record note, Holder section | Kept, D14 and D15 |
| C41 | Main currency and time zone | Settings, Time zone and money | Kept, D18 |
| C148 | Own photo as the record header (C3) | Record header, cover photo | Gap, D29 |
| D42–D43 | Exact, month-only or missing date; confirm the exact day later | Form key-date field; "sometime in…" wording | Kept, D16 |
| D44 | Missing dates surfaced gently, with an optional task | Overview "Dates to find" | Kept; the task is a **Gap**, D10 |
| D45 | Implausible dates flagged | Form message, "Save as given" | Kept, D16 |
| D46 | Dates confirmed in plain words | Form echo, rows, record | Kept, D16 |
| D47 | Smart default reminders, visible and editable | Form "(suggested)", record dates | Kept, D15 and D16 |
| D48–D50 | Urgent directly, the rest in the digest; in-app and email; quiet hours | Settings Notifications; Overview attention items | Kept, D10 and D18 |
| D51 | Test notification | Settings Email delivery (and first session) | Kept, D18; T34 |
| D52 | Reminders stay until handled | Overview Coming up, "Reminder sent by email" | Kept, D10 |
| D53 | Told when emails fail | Shell notice, Settings | Kept, D07 and D18 |
| D54 | Exactly once | – | System |
| D55 | Auto-roll visible and undoable | What changed, Activity, record History | Kept, D11, D15 and D21 |
| D56 | Action-required renewals expire | Expired pill; decision card "Add the new date" | Kept, D10 |
| D57 | Snooze or mark handled | Decision card, Coming up | Kept, D10 (snooze to a chosen day) |
| D58 | Recurring tasks and events | Form cycle, date and time | Kept, D16 |
| E59–E64 | Digest cadence, contents, actions, quiet week, time zone, suggestions off | Digest email, action landing page, Settings | Ticket T27 (#28) |
| F65–F69 | Quick add on phone, camera, home screen, hints, Inbox | Quick add, manifest | Kept, D08 and D19 |
| F70 | Captures make no reminders until sorted | Inbox intro | Kept, D22 |
| F71–F74 | Forwarding address, captures from email, verified senders | Settings Email forwarding; Inbox tag | **Gap**, D18 |
| F75–F76 | Capture suggestions, duplicates and merge | Inbox cards, merge dialog | Ticket T24 (#25) |
| F77 | Inbox reminders in the digest | Digest | Ticket T27 |
| F146 | Inbox nudge: one quiet line on the Overview (L8) | Overview, under the decision card | Gap, D11 |
| F147 | Date spotting in Quick add, offered as the date hint (L9) | Quick add, "Add a hint" | Gap, D28 |
| G78–G79 | Named links, both directions | Record Connected | Kept, D15 |
| G80 | Connection suggestions on create | Form "Connect it?" | Kept, D16 |
| G81 | Links stay in the workspace | – | System |
| G82–G84 | Possibly covered by, overlapping cover, explainable | Record side column | Kept, D15 |
| H1 85–87 | Upload, scanning, previews | Record Files, file tile, preview dialog | Kept, D15 |
| H1 88–89 | Identity documents with Holder; Documents by Type, tags and smart views | Documents area, Holder | Kept, D14 |
| H1 90 | Download all for a record or Plan | Files "Download all" | Kept, D15; Plan in T31 |
| H1 91 | Extra encryption for sensitive fields | Lock note on fields | Ticket T15 (#16) |
| H2 92–100 | Car with suggested dates; items; warranty status; upkeep; item page; disposal and its questions; replaces; claims | Record item sections, Assets area | Kept, D14 and D15 |
| H3 101–103 | Commitments with cycle and price; checklist; All recurring with totals and timeline | Area lists, Recurring | Kept, D14 and D20 |
| H3 104–105 | Price change and history; cancellation | Record Recurring section, decision card | Kept, D10 and D15 |
| H3 106 | Policy covers items and people | Connected | Kept, D15 |
| H4 107–111 | Costs on any record; projected money; loans and bills; currencies; cost of ownership | Record Costs, Recurring | Kept, D15 and D20 |
| H5 112–114 | Property; located at; rent and utilities | Home area, Connected, Recurring | Kept, D14 and D15 |
| H6 115 | Tasks on any record | Form, Connected, Productivity area | Kept, D14 to D16 |
| H6 116 | Mark tasks done | Task rows | **Gap**, D10 |
| H7 117–123 | Create a trip, Trip page, checks, cost, states | Inbox, Trip page, Travel area | Ticket T31 (#32) |
| I124–I125 | Attention-first Overview; hide or reorder areas | Overview | Kept, D10 and D11 |
| I126 | Calendar with filters: area, Type and kind of entry (Events, Key dates, both) | Calendar | Kept, D13 (kind filter is new) |
| I149 | 12-week strip on each Overview area card | Overview, Your areas | Gap, D11 |
| I127–I129 | Search, results with attachments, saved views (the Overview header search box is I127) | Search page, sidebar, "More", Overview header | Ticket T25 (#26) |
| J130–J131 | Insights in context, saying what they include | Costs, Recurring, coverage | Kept, D15 and D20 |
| K132–K135 | Activity, undo, record history, no views | Activity, record History | Kept, D15 and D21 |
| L136 | Spreadsheet import | Import page | Ticket T32 (#33) |
| L137–L138 | Full export, calendar feed | Settings Your data and Calendar feed | Ticket T33 (#34) |
| M139 | Support access only by the user's grant | Security log | **No ticket** (Q13) |
| M140 | No trackers | Privacy page; T35 analytics | Kept; Ticket T35 |
| M141, M143 | Isolation; works with cache down | – | System (calm error states, D03) |
| M142 | Deletion wording | Public, Settings | Ticket T30 |
| M144 | Phone, screen reader, keyboard | All pages (section 8) | Every PR |
| M145 | Plain wording | All pages (section 2) | Every PR |

**Could the new layout lose anything?** Five checks, each with a safeguard:
1. The phone "More" sheet puts areas, Recurring, Activity, Settings and Sign out two taps away. They are not lost, Inbox and Overview stay one tap away, and the delivery notice shows on every page.
2. The record page's two columns stack on phone with "Jump to" chips, so Connected and Files are not buried.
3. Rearranging moves behind a "Rearrange" button, but the hidden-areas list and "Show again" stay.
4. The Overview's "Overdue tasks" and "Expiring soon" lists merge into Coming up, and the decision card keeps every item.
5. Sign out moves from beside the email into the sidebar bottom or "More", and stays one tap away on desktop.

## Appendix C: every mockup element and what happens to it

| Mockup | Element | In the plan |
|---|---|---|
| All app mockups | Logo with overprint circles; Overview, Inbox (count 3), Calendar; "Your areas" with ink squares and counts; Settings with the user's initial | App frame (D07). Quick add, Recurring and Activity are added as decided (Q2). |
| Overview | Date line; greeting with accent word | D10 |
| | Search with "Ctrl K" (Figma: "Search your records") | Matched to story 127, T25; no new story |
| | "This month" card (Figma: expected total, "Open Recurring") | **Left out** (owner declined, 7 December 2026) |
| | Add | Add menu (D05, D07) |
| | Decision card: label, title, explanation, Keep it / I cancelled it / Ask me Friday, confirmation text, Undo | D10, reworded: no "overdue", "Cancel it" starts Ending, "Ask me on…" |
| | "Your weekly digest is ready", "Preview the digest" | **Left out** (owner; the digest is an email) |
| | Next 14 days: Event and Key date legend, Open calendar, strip, entries listed underneath | D10 |
| | Coming up: "sorted by date", thumbnails, sub-lines with "€412 expected", status pills | D10 |
| | Money ahead chart and month totals | **Left out** (owner; beyond spec) |
| | Your areas: Rearrange, tinted cards, letter tile, count, next date, 12-week strip | D11 (strip is story 149) |
| | What changed: actor dots, text, time, "automatic", Undo | D11 |
| Calendar | Line "Events and key dates, all areas"; month title; previous / Today / next; Add | D13 |
| | Area chips; Type filter | D13 |
| | Filter by kind: "Events and key dates" dropdown (Figma) | D13, story 126 amended (owner approved, 7 December 2026) |
| | Month / Week / List switch (Figma) | **Left out** (owner declined, 7 December 2026); Month only |
| | Trip bar across days (Figma) | **Left out** (owner declined, 7 December 2026) |
| | Grid: weekdays, shaded weekends, other-month days, today circled, selected day, event and key-date tags, day button names | D13 |
| | Selected-day panel: kind tag, title, detail, reminder, Open record, "Nothing on this day. Enjoy it." | D13 |
| | "How to read it" key | D13 |
| Area | Label "Area", tinted header, Archived (2), New subscription | D14 ("New…" menu) |
| | Next renewal card; Decide soon card with "Answer now" | D14 |
| | "Expected each month" card | **Left out** (owner; beyond spec) |
| | "All subscriptions", filter box, "Sorted by next date", table columns, initial tiles, plan line, chevron | D14 |
| Record | Breadcrumbs; illustrated header; state pill ("In use" becomes "Owned"); Edit; Archive | D15 |
| | Important dates tiles with reminders, "€412 expected" and pills | D15 |
| | Details | D15 |
| | History with Undo | D15 |
| | Files: PDF and JPG tiles, Add file | D15 |
| | Connected: intro line, tiles, Connect something | D15 |
| Form | Breadcrumbs; "Add a subscription"; "Only the name is required" | D16 |
| | Type chips | **Left out** (owner; the type is chosen before the form) |
| | The basics: Name, Cost, Currency, Every Month/Year/Week, "never marks anything as paid" | D16 |
| | Dates and reminders: Next renewal, Remind me with "(suggested)", explanation | D16 (no "daily email", Q5) |
| | Free trial ends, implausible message | D16 (no "Did you mean…") |
| | Extras: Notes; file drop with size and scanning line, Choose file | D16 (real size limit) |
| | Save, Cancel | D16 |
| | Preview card; "In a hurry?" card | D16 |
| Settings | Title and intro line; section menu | D18 |
| | Notifications intro "Calm by default…" | D18 |
| | Daily reminder email with time | **Left out** (not in spec; Q5) |
| | Weekly digest with day and time | Cadence in T27; day and time left out (Q5) |
| | Quiet hours | D18 |
| | Suggestions switch | T27 |
| | "Emails are arriving", address, Send a test email | D18 |
| | "Last delivered today at 08:00" | **Left out** (the API does not report it) |
| | Time zone picker; "Your browser says…" | D18 |
| | Account: email verified, Change email, Password "Last changed", Change password | T29 (Change); D18 (email shown) |
| | Sign out on this device | D18 |
| | Download my data | T33 |
| | Delete account | T30 |
| Sign in | Poster: logo, illustration, promise, sub-line | D12 |
| | Form: Welcome back, sub-line, Email, Password, Sign in, "New here? Create an account" | D12 |
| | "Forgot it?" | T29 |
| | Privacy line | D12, reworded ("no routine staff access"; encryption claim after T15) |
| Landing | Header: nav, Sign in, Get started free | D25 |
| | Hero: label, heading with accent, sub-line, two buttons, example cards | D25 (cards are static pictures) |
| | 8 area tiles with descriptions | D25 (Productivity in burgundy; Finance wording) |
| | How it works, 3 steps | D25 |
| | Private by design, 3 claims | D25, wording gated on T15 and T30 |
| | Call to action; footer | D25 |

The **explorations** (`mockups/explorations/*`) are rejected rounds. They are not built; visual-direction §2 records why.

## Appendix D: every route and component, and its PR

| Route (`apps/web/src/app`) | PR |
|---|---|
| `layout.tsx` (fonts, `dir`), `providers.tsx` (toast provider), `globals.css`, `manifest.ts` | D00, D01, D05, D08 |
| `(public)/page.tsx`, `features`, `how-it-works`, `pricing`, `privacy`, `faq`, `(public)/layout.tsx` | D25, D26 |
| `(auth)/layout.tsx`, `sign-in`, `sign-up`, `verify-email` | D12 |
| `app/layout.tsx` (shell) | D03, D07 |
| `app/page.tsx` (Overview) | D10, D11 |
| `app/calendar` | D13 |
| `app/[module]`, `app/[module]/archived` | D14 |
| `app/records/[recordId]`, `…/edit`, `app/records/new/[typeKey]` | D15, D16 |
| `app/recurring` | D20 |
| `app/capture`, `app/inbox` | D19, D22 or T24 |
| `app/activity` | D21 |
| `app/settings` | D18 |
| `health` | D24 |
| New: `not-found.tsx`, `error.tsx`, `global-error.tsx` | D03 |
| New from tickets: search (T25), import (T32), trip (T31 uses the record route), first session (T34), digest action landing (T27), password reset pages (T29), account deleted (T30) | Tickets |

| Component folder (`apps/web/src/components`) | Files | PR |
|---|---|---|
| `ui/` | badge, button, button-link, button-styles, card, field-styles, focused-heading, form-alert, form-field, input, label, select, textarea; plus the new pieces in section 3 | D00 to D06 |
| `app/` | app-shell, app-nav, nav-icons, use-current-session, use-workspace-id | D07 |
| `overview/` | overview-page, calendar-page, overview-queries, rearranged-areas, use-day-words | D10, D11, D13 |
| `key-dates/` | attention-list, key-date-field, reminder-select, implausible-dates-warning, key-date-queries, use-key-date-words | D10, D16 |
| `records/` | module-record-list, record-rows, record-page, record-form, record-form-schema, field-kind-inputs, date-time-field, new-record, edit-record, record-queries, query-status, use-type-wording | D14 to D17, D03 |
| `documents/` | document-list, document-queries | D14 |
| `people/` | holder-section | D15 |
| `links/` | record-links-section, connection-suggestion-fields, link-queries, use-relationship-words | D15, D16 |
| `files/` | record-files, file-preview, file-queries, use-file-size-text | D15, D16 |
| `costs/` | record-costs, costs-queries, use-amount-text, use-day-text, use-money-format | D15 |
| `cover/` | record-coverage, coverage-queries | D15 |
| `assets/` | record-item, item-warranty, item-upkeep, item-claims, item-disposal, item-connections, calendar-day, assets-queries | D15 |
| `recurring/` | recurring-page, recurring-totals, recurring-by-area, renewal-timeline, subscription-checklist, record-recurring, record-price-history, record-cancellation, how-to-cancel, cycle-field, cancellation-queries, recurring-queries, renewing-cost-of, use-cycle-words, use-record-price-change, use-subtotal-text | D15, D16, D20 |
| `capture/` | capture-page, inbox-page, capture-queries | D19, D22 or T24 |
| `activity/` | activity-page, activity-queries | D21 |
| `settings/` | settings-page, notification-times-form, email-delivery-section, delivery-problem-notice, time-zone-prompt, settings-queries, currencies, time-zones | D07 (notices), D18 |
| `auth/` | sign-in-form, sign-up-form, email-verification, use-auth-error-message, use-enter-app | D12 |
| `site/` | site-header, site-footer, page-intro, feature-card, feature-grid, screenshot-placeholder | D25, D26 |
| `health/` | health-panel, use-health-report | D24 |

---

## Coverage check

**What was checked (2 December 2026):**

| Check | How | Result |
|---|---|---|
| Spec user stories | All 149 numbered stories in `docs/specs/0001-omniva-mvp.md`, one by one | Every visible story has a page and PR or ticket (Appendix B). Four gaps found and added: C31 to C33 (custom types, General area, tags and custom fields), D44 (task to find a date), F71 to F74 (forwarding screen), H6 116 (Mark done). One story has no ticket: M139 (Q13). |
| Mockups | Every element of `overview-chosen.dc.html` and the seven `app/*.dc.html` files | Every element is either planned or left out with its reason (Appendix C). Explorations are rejected rounds. |
| Current app | Every route under `apps/web/src/app` and every file under `apps/web/src/components` | Each has a PR (Appendix D). Added: manifest and icons (D08), health page (D24), 404 and error pages (D03), notices in the new strip (D07), the capture-sorting view (D16), the unmade-links notice (D15). |
| Open tickets | `gh issue view` for #16, #25, #26, #28, #30, #31, #32, #33, #34, #35, #36 | Every screen, section and message is named with its page and shared pieces (section 4 ticket table). New: T27's digest action landing page, T29's 72-hour notice and lockout message, T30's "account deleted" page, T35's staging ribbon (suggested). |
| visual-direction.md §3 to §10 | Every token, size, rule and open question | Tokens, fonts, Productivity ink, sidebar and ADR: done. Missing tokens and type scale: D01. Rules: section 2. Phone layout: decided (Q1). Dark mode and custom icons: Phase 6. §9 ideas: section 5. §10 build order: kept, except auth moves earlier so T29 can start. |
| Cross-cutting | Accessibility, Arabic readiness, languages, time zones, states, print, performance, tests, Definition of done | Section 8. |

**Deliberately left out, with the reason:**

| Item | Reason |
|---|---|
| Money ahead chart, in-app digest card, "Expected each month", type chooser chips | Owner decision; beyond spec |
| "Download my data" before T33 | It is spec story L137; it arrives with T33 |
| "Daily reminder email at 08:00", digest day and time | Not in the spec (Q5) |
| "Last delivered today at 08:00" | The API does not report it; low value |
| "Did you mean 07/12/2026?" on an implausible date | Guessing the intended date is assuming; the spec only asks to flag it (D45) |
| The mockups' sunflower focus ring | Fails 3:1 on cream; the ink ring is used |
| Mockup chips at 40px | Raised to 44px |
| "3 days overdue" on a subscription; "Marked as cancelled" | Conflicts with auto-roll, the glossary and "ask, never assume" |
| An interactive hero on the public site | D3 rejected an interactive demo; the cards are pictures |
| Workspace switcher, calendar workspace filters | One workspace in the MVP (stage 2) |
| Label reading from photos; bank linking | Out of scope (AI, document text, integrations) |
| Arabic interface itself; dark mode; custom icon set | Out of scope or later; the code stays ready |
| Support access grant screen (M139) | No ticket; owner decides (Q13) |
| Changes to default reminders (R3) | Not decided; current defaults stay |
| Automatic screenshot comparison in CI | Flaky; screenshots for review only (Q9) |

---

## 9. Sources

- Bobby subscription tracker review, MacStories: https://www.macstories.net/reviews/bobby-subscription-tracking-made-easy/
- Bobby app review, WhistleOut: https://www.whistleout.com/CellPhones/Apps/bobby-app-review
- Rocket Money reviews, Trustpilot: https://www.trustpilot.com/review/rocketmoney.com?page=5
- Rocket Money on Reddit, summary (from a competitor, so read with care): https://joingerald.com/learn/financial-wellness/rocket-money-reddit
- Monarch Money, tracking recurring bills: https://www.monarchmoney.com/whats-new/track-recurring-bills-and-subscriptions
- Monarch Money, Bill Sync ("mark as paid"): https://www.monarch.com/blog/introducing-bill-sync
- Cancel Alerts (7/3/1-day trial reminders, "I cancelled it"): https://apps.apple.com/us/app/-/id6760212109
- Trustworthy, family document organiser: https://www.trustworthy.com/blog/family-operating-system
- Centriq home app, This Old House: https://www.thisoldhouse.com/smart-homes/keep-track-of-home-maintenance-with-the-centriq-home-app
- HomeZada reviews, TrustRadius: https://www.trustradius.com/products/homezada/reviews
- Sortly reviews, Capterra: https://www.capterra.com/p/169199/Sortly-Pro/reviews/
- TripIt passport renewal reminder: https://www.tripit.com/web/blog/news-culture/passport-renewal-reminder
- Wanderlog vs TripIt: https://wanderlog.com/blog/2024/11/26/wanderlog-vs-tripit
- Things 3 review, MacStories: https://www.macstories.net/reviews/things-3-beauty-and-delight-in-a-task-manager/
- Todoist, dates and Quick Add: https://todoist.com/Help/DatesTimes
- Todoist 10 review, MacStories: https://www.macstories.net/reviews/todoist-10-brings-intelligent-input-themes-and-new-gestures/
- NN/g, empty states in complex applications: https://www.nngroup.com/articles/empty-state-interface-design/
- NN/g, user control and freedom: https://www.nngroup.com/articles/user-control-and-freedom/
- Mozilla, "Undo, not confirmation": https://wiki.mozilla.org/UsabilityDesignPatterns/UndoNotConfirmation
- A List Apart, "Never use a warning when you mean undo": https://alistapart.com/article/neveruseawarning
- Andy Matuschak, "Prefer undo to confirmation steps": https://notes.andymatuschak.org/zXH4ASvHNz488hCNgrBjQJK
- Android, navigation bar (3 to 5 destinations): https://developer.android.com/develop/ui/compose/components/navigation-bar
- Calm technology, IEEE Spectrum: https://spectrum.ieee.org/calm-tech
