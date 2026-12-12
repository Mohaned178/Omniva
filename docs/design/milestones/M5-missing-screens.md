# M5 Missing screens

[GitHub milestone 5](https://github.com/Mohaned178/Omniva/milestone/5) · branch `milestone/m5-missing-screens` · starts after M4 is merged (D27 is Figma only and can run any time) · owner review G

Design in Figma the screens that have no frame yet, let the owner pick, then build the picked designs. The tickets behind these screens (T25 search, T31 trip, T32 import, T34 first session) are already merged, so their pages work today in the older look.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D27 | Figma only, no code |
| 2 | D27b | builds what the owner picked in review G |

## Items

### D27 Figma screens still missing (no code)
Effort medium · plan §7 Q7 · Figma: [Search](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=12-1125), [Welcome](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=13-1290), [Import](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=13-1406) · specs it touches: none

Work in the existing Figma file through the Figma MCP (`/figma-use` first). The starter plan caps the file at three pages: add frames to the existing pages.

- [x] Trip page designed in Figma: two options to pick from, desktop and phone ([option A](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=254-2226), [option B](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=255-2376); phone [A](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=256-2778), [B](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=256-3092))
- [x] Phone versions of the remaining app screens designed: Inbox, Inbox empty, Recurring, Activity, Area, Record, New record, Settings, Search, Digest, Welcome, Import and 404, on the App page at y=4300 beside the existing three

## Review G

The owner picks from the Figma frames.

- [x] The owner has picked, or their changes are made (12 Dec): Trip **option A**; all 13 phone frames approved as they are; D27b builds the three Trip additions the frames show (Bookings with times and time zones, the trip cost total marked "expected" from story 122, and "Download trip documents"), each additive with a Seam 1 test

### D27b Build the picked screens
Effort high · plan §4 "New screens from upcoming tickets" · Figma: the frames picked in review G · specs it touches: search, trip, import, first-session (whichever exist in `apps/web/e2e/`)

- [x] Search results, Trip, Import and the first session match their picked frames on desktop and phone
- [x] Nothing these pages did before is lost

## Milestone done

- [x] Every item above is ticked, with the shared boxes from the README
- [x] `/code-review` shows no hard violations; `graphify update .` run
- [x] PR open with screenshots and the owner's review answers
