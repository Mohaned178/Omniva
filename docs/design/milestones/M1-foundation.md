# M1 Foundation

[GitHub milestone 1](https://github.com/Mohaned178/Omniva/milestone/1) · branch `milestone/m1-foundation` · starts after D00 (#108) is merged · owner review B

The shared pieces every page is built from (plan §3, groups 0 and A–I), the app frame the owner decided (Q1, Q2, Q14), and the spec update for the ideas the owner approved. No page is redesigned yet.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D01, D09 | D09 is documents only and blocks nothing in M1 |
| 2 | D02 | needs D01's tokens |
| 3 | D03, D04, D05 | each needs D02 |
| 4 | D06, D07, D08 | D06 needs D04 and D05; D07 needs D05; D08 needs D04 |

## Progress (7 Dec 2026)

- **Merged and ticked:** D01, D02, D03, D05, D07, D08, D09.
- **D04:** merged, not ticked; it is checked against Figma on D06's design kit page.
- **D06:** built on `item/m1-d06-kit` (month grid, history timeline, design kit page at `/design-kit`, 404 in production). Left: axe at three sizes and right-to-left, screenshots, measurements against Figma, then merge.
- **Overview fast-track (M2's D10–D11, on its own branch, not part of the M1 PR):** D10 built and within 1px of Figma 6:6; fixes in progress (row actions in a "…" menu, short area names on the Overview, two-part greeting, money without ".00"). D11 next.
- **Still to do for M1:** finish and merge D06, tick D04, Review B, full verification, `/code-review`, the PR.

## Items

### D01 Tokens, type scale, font weights
Effort medium · plan §3 group 0 · Figma: [Design system](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=0-1) · specs it touches: none

- [x] Shadow token for the ink offset shadow (5px cards, 3px rows and buttons) and a paper-grain background, both in `globals.css` only
- [x] The missing colour tokens of plan §3 group 0
- [x] Type scale matches the Figma text styles Display/* and Body/*
- [x] Only the font weights the design uses are loaded

### D02 Icons, pills, area mark, page header, notice strip
Effort medium · plan §3 group A · Figma: [Design system](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=0-1) · specs it touches: any that read badge text

- [x] Icons from lucide-react, including the card-title icons (calendar, clock, history, grid, wallet, file, link, inbox, repeat, mail, search…); the hand-drawn paths in `app/nav-icons.tsx` move to it
- [x] Status and lifecycle pills always carry words and an icon, replacing `badge.tsx` uses
- [x] Area mark, page header (keeps `focused-heading.tsx`) and notice strip as shared pieces

### D03 Empty, loading and error states; 404 and error pages
Effort medium · plan §3 group E · Figma: [404](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=13-1538), [Inbox empty](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=34-1938) · specs it touches: all (loading text)

- [x] Shared empty, loading and error pieces; every empty state teaches and offers one action; loading replaces `records/query-status.tsx`
- [x] Mascot as an inline SVG, used only on welcome, success and empty states, hidden from screen readers
- [x] 404 (`not-found.tsx`) and error pages (`error.tsx`, `global-error.tsx`); "Skip to content" link in the app frame; shell loading and "unavailable" states

### D04 Record row, date tile, section card, file tile, illustrations
Effort medium · plan §3 groups B and F · Figma: [Overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=6-6), [Record](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-719) · specs it touches: none

- [ ] Section card (white, 2px ink outline, offset shadow, optional title icon)
- [ ] Record row (table row on desktop, stacked card on phone), date tile and file tile (with "Checking for malware…" and "Rejected" states) match Figma
- [ ] Illustration kit in `components/art/` holds the mascot and stays inline SVG

### D05 Toast with Undo, dialog, sheet, switch, chips, segmented control, Add menu
Effort high · plan §3 group C; adds the Radix packages through shadcn · Figma: [Quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-130) · specs it touches: none

- [x] Toast with Undo and its provider in `app/providers.tsx`; polite status message; stays at least 10 seconds, pauses on hover or focus, never takes focus
- [x] Dialog and sheet trap and return focus; Esc closes them
- [x] Switch, chips, segmented control (generic; the Calendar shows only Month for now, as D09 settled) and the Add menu

### D06 Timeline, 14-day strip, month grid; design kit page
Effort high · plan §3 groups D and H · Figma: [Calendar](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=9-297), [Overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=6-6) · specs it touches: none

- [ ] History timeline, 14-day strip and month grid (days are buttons; week starts Monday; shape and colour both show the kind of entry)
- [ ] Development-only design kit page showing every M1 piece with invented data, with a right-to-left switch; not built into production

### D07 Sidebar and 5-slot phone bar with More sheet
Effort high · plan §3 group G and §4 "App frame" (Q1, Q2, Q14) · Figma: [Overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=6-6), [Phone overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=25-1441) · specs it touches: activity, capture, coverage, money, overview, recurring, reminders, settings, sign-up

- [x] Sidebar: Add button at the top, search field, Recurring in the main list, Activity beside Settings at the bottom
- [x] Phone bar: Overview, Calendar, Add (teal, centre), Inbox, More; search button in the phone top bar
- [x] Safe area and bottom padding; one `<nav>` element laid out with CSS per size
- [x] Shared `openAppLink` helper in `e2e/support/`; the nine specs above use it on phone; tablet and desktop unchanged

Owner decisions on 7 Dec, to match Figma 5-43: the sidebar shows the short area names (Documents, Assets, Subscriptions, Finance, Home, Productivity, Travel, People), with the full name kept as the accessible name; Digest is not in the sidebar (it stays in the phone More sheet and is linked from Settings); the sidebar fits without a scroll bar: Figma spacing from 900px of window height, slightly tighter rows below, down to 740px.

### D08 Home-screen icons, favicon, manifest colours
Effort low · plan §3 group I (story F67) · Figma: [Design system](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=0-1) · specs it touches: none

- [x] 192 and 512px icons, a maskable 512px, the 180px Apple icon and a favicon from the Figma logo (one teal circle with an ink outline; the owner chose it over the overprint mark on 7 Dec)
- [x] `app/manifest.ts` theme and background become paper `#F5EFE3`; Quick add stays the start page

### D09 Spec update for approved ideas and Figma extras (documents only)
Effort medium · plan §7 Q11 · Figma: [Overview](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=6-6), [Calendar](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=9-297) · specs it touches: none

- [x] L8 (Inbox nudge), L9 (date spotting) and C3 (photo header) added to the spec and the product definition's decision log
- [x] Each Figma extra (Home search box, This month card, Calendar Week and List views, trip bar, Events/Key dates filter) is either matched to a spec story or added to the spec with the owner's approval
- [x] New terms go through `/domain-modeling` into `GLOSSARY.md`

## Review B

Show the owner the design kit page and the sidebar and phone bar in the running app, at phone, tablet and desktop.

- [ ] The owner approves, or their changes are made

## Milestone done

- [ ] Every item above is ticked, with the shared boxes from the README
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
