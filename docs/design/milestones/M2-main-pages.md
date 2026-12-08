# M2 Main pages

[GitHub milestone 2](https://github.com/Mohaned178/Omniva/milestone/2) · branch `milestone/m2-main-pages` · starts after M1 is merged · owner reviews C and D

The pages people use every day, rebuilt from the M1 pieces: Overview, sign in, Calendar, area lists, the record page and the record form.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D10, D12, D13, D14, D15, D16 | each needs only M1 |
| 2 | D11, D17 | D11 needs D10; D17 needs D16 |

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

- [ ] Sign in, sign up, check your email, forgot password, new password and second step screens in the auth layout
- [ ] Paste and password managers allowed; passkeys kept

### D13 Calendar
Effort high · plan §4 "Calendar", as cut back by the owner on 6 Dec · Figma: [Calendar](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=9-297), [Phone calendar list](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=29-1580) · specs it touches: overview (calendar part)

- [ ] Month grid, selected-day panel, one-line legend, two dropdown filters (areas; events and key dates, story 126)
- [ ] Month view only: Week and List views and the trip bar were declined by the owner on 7 Dec (D09), so no switcher and no trip bar

### D14 Area list and Archived
Effort medium · plan §4 "Area list" · Figma: [Area: Subscriptions](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=10-643) · specs it touches: type-packs, documents, assets, vehicle

- [ ] Area list matches Figma, with each row's next date, amount per cycle and reminder
- [ ] Archived, Documents smart views and People kept

### D15 Record page
Effort high · plan §4 "Record page" · Figma: [Record](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-719) · specs it touches: vehicle, assets, coverage, links, files, money, recurring, activity, documents

- [ ] Header, Important dates, Details, Costs, History, Connected and Files as in Figma
- [ ] Every current record action still works

### D16 New and edit record form, file drop, sorting a capture
Effort high · plan §4 "New and edit record form" · Figma: [New record form](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-967) · specs it touches: vehicle, key-dates, type-packs, links, capture, money

- [ ] New and edit form with live preview
- [ ] File drop
- [ ] Sorting a capture into a record keeps its data

### D17 Tags and custom fields
Effort medium · plan §4 "Tags and custom fields" (gap C33) · Figma: [New record form](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-967) · specs it touches: type-packs

- [ ] Tags and custom fields in the form and on the record page, with Seam 3 tests

## Review C

The Overview in the running app, desktop and phone.

- [ ] The owner approves, or their changes are made

## Review D

The record page and the form at three sizes.

- [ ] The owner approves, or their changes are made

## Milestone done

- [ ] Every item above is ticked, with the shared boxes from the README
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
