# M3 Supporting pages

[GitHub milestone 3](https://github.com/Mohaned178/Omniva/milestone/3) · branch `milestone/m3-supporting-pages` · starts after M2 is merged · owner review E

Every remaining app page in the riso look, and support access by the user's own grant (spec story 139, owner decision Q13).

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D18, D19, D20, D21, D22, D23, D24 | each needs only M1 and M2 |
| 2 | S139 | its grant screen lives in D18's Settings, Security section |

## Items

### D18 Settings frame, Email forwarding, Account
Effort medium · plan §4 "Settings" · Figma: [Settings](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=12-941) · specs it touches: settings, reminders, money

- [ ] Settings sections as in Figma, including Email forwarding (gap) and Account
- [ ] The sections earlier tickets added (Security, Notifications and digest, Your data, Calendar feed) use the M1 pieces

### D19 Quick add
Effort medium · plan §4 "Quick add", phone first · Figma: [Quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-130), [Phone quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=25-1525) · specs it touches: capture

- [ ] Quick add on desktop and phone
- [ ] Success toast with the mascot

### D20 Recurring
Effort medium · plan §4 "Recurring" · Figma: [Recurring](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=9-529) · specs it touches: recurring, coverage

- [ ] Recurring page matches Figma
- [ ] Totals are "expected", never "paid"

### D21 Activity
Effort medium · plan §4 "Activity" · Figma: [Activity](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=10-503) · specs it touches: activity

- [ ] Timeline grouped by day; Undo where the API offers it

### D22 Inbox
Effort medium · plan §4 "Inbox" · Figma: [Inbox](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-251), [Inbox empty](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=34-1938) · specs it touches: capture

T24 (#25, suggestions) is merged. First check what it already restyled; build only what is left.

- [ ] Inbox matches Figma, including T24's suggestion cards and merge dialog
- [ ] "Your Inbox is clear." empty state with the mascot

### D23 Make your own type, and the General area
Effort medium · plan §4 "Make your own type" (gaps C31 and C32) · Figma: none (follow the plan and the design system page) · specs it touches: type-packs

- [ ] Make-your-own-type flow, with Seam 3 tests
- [ ] The General area, with Seam 3 tests

### D24 Health page, light restyle
Effort low · plan §4 "Health page" · Figma: none · specs it touches: none

- [ ] `/health` uses the riso pieces

### S139 Support access only by the user's time-limited grant
Effort high · spec story 139, plan §7 Q13 · Figma: [Settings](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=12-941) · specs it touches: settings

This is new behaviour, not a restyle: follow every CLAUDE.md ticket step, including row-level security and isolation tests, and `/domain-modeling` for any new term (for example the grant itself).

- [ ] Settings, Security: the user grants support access for a chosen time and scope, and can end it early
- [ ] Without an active grant, no staff path can read workspace content (isolation test)
- [ ] Granting, using and ending access are each recorded in the Security log
- [ ] Privacy wording changes from "no routine staff access" only in this item, to match what it builds
- [ ] Tests at the relevant seams pass, including the isolation suite for every new endpoint

## Review E

A phone walk-through of every app page, in the running app.

- [ ] The owner approves, or their changes are made

## Milestone done

- [ ] Every item above is ticked, with the shared boxes from the README
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
