# M2 Main pages

[GitHub milestone 2](https://github.com/Mohaned178/Omniva/milestone/2) · branch `milestone/m2-main-pages` · starts after M1 is merged · owner reviews C and D

The pages people use every day, rebuilt from the M1 pieces: Overview, sign in, Calendar, area lists, the record page and the record form.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D10, D12, D13, D14, D15, D16 | each needs only M1 |
| 2 | D11, D17 | D11 needs D10; D17 needs D16 |

As run (started 8 Dec): D10 and D11 were built early during M1 (owner's fast-track) and merged first. Then D12, D13 and D14 in parallel; D15 and D16 after D14, because D14's New… menu changes how every spec adds a record; D17 last, since it edits both D15's record page and D16's form.

## Status

| Item | State |
|---|---|
| D10, D11 Overview | Merged and ticked; Review C approved 9 Dec |
| D12 Sign in | Merged and ticked (new resend endpoint; one input drawn as six code boxes) |
| D13 Calendar | Merged and ticked (reminder and amount added to calendar entries; Type filter kept as a third dropdown) |
| D14 Area list | Merged and ticked (New… menu; every spec adds records through it) |
| D15 Record page | Merged and ticked (amounts drop ".00"; item forms open on a button; Mark done on open Tasks in Connected) |
| D16 Record form | Merged and ticked (Remind me without "Other…" in the group; date precision behind "Not sure of the exact day?"; sorting a capture keeps the cycle) |
| D17 Tags and custom fields | Merged and ticked (tags and custom fields in Extras, shown in Details, not on rows; Warranty card in day wording; Mark done inside the Task row, on its own line when the row is narrow) |

## Owner decisions (8 Dec)

- **The bar is a 100% match with Figma.** Where `frontend-plan.md` and a Figma frame disagree on look or copy, Figma wins; the plan still decides behaviour Figma does not show, and nothing a page did is lost.
- **D12:** Figma's "Send it again" on Check your email is built, with a new rate-limited `POST /v1/auth/email-verification/resend` (same answer for every address). The poster is cream as in Figma; no privacy line Figma does not show.
- **D13:** the Type filter ("Kind of record") stays, as a third dropdown after Figma's two. Reminder and expected amount are added to calendar entries (additive) so the day panel and phone list can show them as Figma does.
- **Review C (9 Dec):** the owner approved the Overview (after a tablet header fix). A date pill says "Soon" within 14 days, not 7, to match Figma and the Next 14 days strip; one rule for every date pill.
- **Review D (9 Dec):** the owner approved the record page and the form at three sizes (after the breadcrumb was underlined and given Figma's 28px gap). When the cycle changes and the chosen reminder no longer fits it, Remind me switches to the suggested reminder for the new cycle (as D16 built it); a reminder that still fits is left alone.
- **D16:** the cycle control is Figma's Week | Month | Year plus an "Other…" choice for every 3 or 6 months and a custom rule. Figma's "Notes" box is left out (records have no notes field; a note can be a custom field).

## Items

### D10 Overview, top half
Effort high · plan §4 "Overview" and §7 Q4, Q6 · Figma: [Overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=6-6) · specs it touches: overview, key-dates, reminders

- [x] Greeting in the workspace time zone
- [x] Decision card follows Q4 (one decision at a time, soonest first) with its three answers
- [x] Next 14 days strip and list; Coming up with status pills; Dates to find with "Make a task to find it"
- [x] Mark done on Tasks (new Seam 3 test)
- [x] Each section loads and fails on its own; at most one calendar request for the page

### D11 Overview, bottom half
Effort high · plan §4 "Overview" · Figma: [Overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=6-6) · specs it touches: overview, activity

- [x] Your areas with 12-week strips and Rearrange by buttons (no dragging)
- [x] What changed with Undo; quiet-week empty state ("Nothing needs you this week.")
- [x] The L8 Inbox nudge (story 146); the This month card was declined by the owner on 7 Dec and is not built

### D12 Sign in, sign up, verify email
Effort medium · plan §4 "Sign in, sign up and verify email" · Figma: [Sign in](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=2-2), [Sign up](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=2-37), [Check your email](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=21-21), [Second step](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=21-150) · specs it touches: sign-up

- [x] Sign in, sign up, check your email, forgot password, new password and second step screens in the auth layout
- [x] Paste and password managers allowed; passkeys kept

### D13 Calendar
Effort high · plan §4 "Calendar", as cut back by the owner on 6 Dec · Figma: [Calendar](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=9-297), [Phone calendar list](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=29-1580) · specs it touches: overview (calendar part)

- [x] Month grid, selected-day panel, one-line legend, two dropdown filters (areas; events and key dates, story 126)
- [x] Month view only: Week and List views and the trip bar were declined by the owner on 7 Dec (D09), so no switcher and no trip bar

### D14 Area list and Archived
Effort medium · plan §4 "Area list" · Figma: [Area: Subscriptions](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=10-643) · specs it touches: type-packs, documents, assets, vehicle

- [x] Area list matches Figma, with each row's next date, amount per cycle and reminder
- [x] Archived, Documents smart views and People kept

### D15 Record page
Effort high · plan §4 "Record page" · Figma: [Record](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-719) · specs it touches: vehicle, assets, coverage, links, files, money, recurring, activity, documents

- [x] Header, Important dates, Details, Costs, History, Connected and Files as in Figma
- [x] Every current record action still works

### D16 New and edit record form, file drop, sorting a capture
Effort high · plan §4 "New and edit record form" · Figma: [New record form](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-967) · specs it touches: vehicle, key-dates, type-packs, links, capture, money

- [x] New and edit form with live preview
- [x] File drop
- [x] Sorting a capture into a record keeps its data

### D17 Tags and custom fields
Effort medium · plan §4 "Tags and custom fields" (gap C33) · Figma: [New record form](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-967) · specs it touches: type-packs

- [x] Tags and custom fields in the form and on the record page, with Seam 3 tests

## Review C

The Overview in the running app, desktop and phone.

- [x] The owner approves, or their changes are made

## Review D

The record page and the form at three sizes.

- [x] The owner approves, or their changes are made

## Milestone done

- [ ] Every item above is ticked, with the shared boxes from the README
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
