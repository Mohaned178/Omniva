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

- [ ] Trip page designed in Figma
- [ ] Desktop Week and List calendar views designed, if D09 placed them in the spec and the owner picked them
- [ ] Phone versions of the remaining app screens designed

## Review G

The owner picks from the Figma frames.

- [ ] The owner has picked, or their changes are made

### D27b Build the picked screens
Effort high · plan §4 "New screens from upcoming tickets" · Figma: the frames picked in review G · specs it touches: search, trip, import, first-session (whichever exist in `apps/web/e2e/`)

- [ ] Search results, Trip, Import and the first session match their picked frames on desktop and phone
- [ ] Desktop Week and List calendar views, if D09 placed them in the spec and the owner picked them
- [ ] Nothing these pages did before is lost

## Milestone done

- [ ] Every item above is ticked, with the shared boxes from the README
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
