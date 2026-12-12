# M3 Supporting pages

[GitHub milestone 3](https://github.com/Mohaned178/Omniva/milestone/3) · branch `milestone/m3-supporting-pages` · starts after M2 is merged · owner review E

Every remaining app page in the riso look, and support access by the user's own grant (spec story 139, owner decision Q13).

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D18, D19, D20, D21, D22, D23, D24 | each needs only M1 and M2 |
| ~~2~~ | ~~S139~~ | deferred by the owner on 9 Dec (see Owner decisions) |

## Status

| Item | State |
|---|---|
| D18 Settings | Merged and ticked (explicit Save settings kept; Your data and Calendar feed hidden until T33; new /verify-sender page; shared fields now 49px and segmented control fixed inside forms) |
| D19 Quick add | Merged and ticked (phone puts the photo buttons above the text box; "On your phone" card desktop only; hints fold under "Add a hint"; inline "✓ Added to your Inbox." with "Open the Inbox", no toast, no mascot; "Uploading…" still announced to screen readers) |
| D20 Recurring | Merged and ticked (At a glance cards "Every month · expected" and "Every year · expected", with a test that no "paid" wording appears; By area chips; Renewals as record rows with Soon (14 days), Later, Ending; checklist as one flat list of chips, scrolling inside its card, with the explicit Add selected button kept; conversion line rounds the rate to 4 places and writes the date as "10 Dec") |
| D21 Activity | Merged and ticked (one white card per day in the workspace time zone: Today, Yesterday, then the date; Omniva's own changes show the Omniva dot and Undo where the API allows it, with toasts for done and refused as on the Overview; footer "Activity records changes, never who looked at what."; times read 00:05, not 24:05; Figma's per-change detail lines left out, as the API returns none; record titles keep the shared underlined link style) |
| D22 Inbox | Merged and ticked (merge asks to confirm, as it has no Undo; Forwarded email tag from the capture's email; Sort always shown, says so when no kind is chosen) |
| D23 Make your own type, General | Merged and ticked (builder page in the record-form card style, from the Add menu and each area's New… menu; each key-date field gets a default reminder through an additive API change, with Seam 1 and isolation tests; General has a neutral ink, sits last among areas, and shows in the sidebar, Overview and Calendar area filter once it has records; custom type edit and delete not built, as neither the API nor the plan has them) |
| D24 Health page | Merged and ticked (Omniva logo and "System health" heading over a white riso card; status pills with icons, status words unchanged; paper grain; no navigation, no personal data; new health.spec) |
| S139 Support access | Deferred (owner, 9 Dec) |
| Code review | 18 findings fixed (Your sign-in rename, add-sender form, verify-sender return after sign-in, Passed in ink, Inbox file tags and dated hints, Add-menu custom type asks for an area, and more); verification found 3 more in the new tests, fixed |
| Milestone | PR #113; merges on green CI (owner, 11 Dec) |

## Owner decisions (9 Dec)

- **The bar is a 100% match with Figma** (as in M2). Where `frontend-plan.md` and a Figma frame disagree on look or copy, Figma wins; the plan still decides behaviour Figma does not show, and nothing a page did is lost.
- **S139 is deferred.** No staff or admin path exists anywhere today (`omniva_app` is NOBYPASSRLS, the API is the only reader per ADR 0009/0019), so "no access" is true. The privacy wording stays as it is; the time-limited grant is built when a support tool exists, under a new ADR. M3 has only wave 1.
- **D19:** after saving, Figma's inline "Added to your Inbox." line with "Open the Inbox", not a toast, and no mascot.
- **D23:** a custom type's key-date fields each get a default reminder, through an additive API change (Seam 1 and isolation tests).

## Items

### D18 Settings frame, Email forwarding, Account
Effort medium · plan §4 "Settings" · Figma: [Settings](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=12-941) · specs it touches: settings, reminders, money

- [x] Settings sections as in Figma, including Email forwarding (gap) and Account
- [x] The sections earlier tickets added (Security, Notifications and digest, Your data, Calendar feed) use the M1 pieces

### D19 Quick add
Effort medium · plan §4 "Quick add", phone first · Figma: [Quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-130), [Phone quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=25-1525) · specs it touches: capture

- [x] Quick add on desktop and phone
- [x] After saving, the inline "Added to your Inbox." line with "Open the Inbox" (owner, 9 Dec: no toast, no mascot)

### D20 Recurring
Effort medium · plan §4 "Recurring" · Figma: [Recurring](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=9-529) · specs it touches: recurring, coverage

- [x] Recurring page matches Figma
- [x] Totals are "expected", never "paid"

### D21 Activity
Effort medium · plan §4 "Activity" · Figma: [Activity](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=10-503) · specs it touches: activity

- [x] Timeline grouped by day; Undo where the API offers it

### D22 Inbox
Effort medium · plan §4 "Inbox" · Figma: [Inbox](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-251), [Inbox empty](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=34-1938) · specs it touches: capture

T24 (#25, suggestions) is merged. First check what it already restyled; build only what is left.

- [x] Inbox matches Figma, including T24's suggestion cards and merge dialog
- [x] "Your Inbox is clear." empty state with the mascot

### D23 Make your own type, and the General area
Effort medium · plan §4 "Make your own type" (gaps C31 and C32) · Figma: none (follow the plan and the design system page) · specs it touches: type-packs

- [x] Make-your-own-type flow, with Seam 3 tests
- [x] The General area, with Seam 3 tests

### D24 Health page, light restyle
Effort low · plan §4 "Health page" · Figma: none · specs it touches: none

- [x] `/health` uses the riso pieces

### S139 Support access only by the user's time-limited grant (deferred by the owner, 9 Dec)
Effort high · spec story 139, plan §7 Q13 · Figma: [Settings](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=12-941) · specs it touches: settings

This is new behaviour, not a restyle: follow every CLAUDE.md ticket step, including row-level security and isolation tests, and `/domain-modeling` for any new term (for example the grant itself).

- [ ] Settings, Security: the user grants support access for a chosen time and scope, and can end it early
- [ ] Without an active grant, no staff path can read workspace content (isolation test)
- [ ] Granting, using and ending access are each recorded in the Security log
- [ ] Privacy wording changes from "no routine staff access" only in this item, to match what it builds
- [ ] Tests at the relevant seams pass, including the isolation suite for every new endpoint

## Review E

A phone walk-through of every app page, in the running app.

- [x] The owner approves, or their changes are made (approved 12 Dec, after the tablet overflow fix on Recurring and the shared area-page layout; owner kept the underlined record titles in Activity, consistent with the Overview and record page)

## Milestone done

- [x] Every item above is ticked, with the shared boxes from the README (S139 deferred by the owner, 9 Dec)
- [x] `/code-review` shows no hard violations; `graphify update .` run (18 findings fixed and verified, 12 Dec)
- [x] PR open with screenshots and the owner's review answers (#113)
