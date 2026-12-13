# M6 Ideas and polish

[GitHub milestone 6](https://github.com/Mohaned178/Omniva/milestone/6) · branch `milestone/m6-ideas-and-polish` · starts after M5 is merged

The ideas the owner approved into the spec in D09, print styles, and the parked "later" items.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D28, D29, D30 | each needs only earlier milestones |
| 2 | D31 | parked: build it only once the owner says yes at the start of M6 |

## Progress (13 Dec 2026)

- **Owner's answers (12 Dec):**
  - **D31:** build the riso icon set and one illustration per Type now. Dark mode is left out by the owner's choice.
  - **D28:** spot dates written with names or numbers: "14 Dec", "14 December 2027", "Dec 14", day-first "14/12/2027", and "2027-12-14". Relative words ("tomorrow") are not spotted.
  - **D28 offer:** a chip under the text with "Use this date" and "Not this". A date the user typed in the field always wins.
  - **D29:** the photo replaces the letter tile at the same size. The user chooses it with "Use as header picture" in the Files card.
- **Ambiguity choices (for the PR):**
  - **D28:**
    - A date with no year means its next occurrence from today, in the workspace's time zone.
    - When the text holds several dates, the first one is offered.
    - A month alone is not offered.
    - A date followed by a short number ("14 Dec 27") is not offered.
  - **D29:**
    - The cover is an additive `coverFileId` on `PATCH /records/{id}`, and a refused choice returns 400 `COVER_FILE_REFUSED`.
    - The cover is cleared when its file moves to another record.
    - Every change is noted in History.
  - **D30:**
    - The recovery codes get a "Print codes" button, which the plan's T29 row lists.
    - Copy and download for the codes are not built.
- **Merged and ticked:**
  - D28 date spotting in Quick add.
  - D29 photo as record header.
  - D30 print styles.
  - D31 riso icon set: 63 icons under lucide's names in `components/icons/`, and `lucide-react` is removed.
- **Merged and ticked (13 Dec):** D31 one illustration per Type.
  - 30 overprint drawings, shown in the record header tile.
  - A Cover photo still replaces the drawing.
  - Custom Types fall back to their home area's drawing, and General gets a stacked-boxes drawing.
  - Every Type key needs a drawing to typecheck.
- **Follow-up, not M6:** `trip.spec.ts` "starts in 8 weeks" fails locally between midnight and 2 a.m. in UTC+2. The test helper `dayFromToday` counts days in UTC, while the page counts from the workspace's local date. CI runs in UTC and is not affected.
- **Done (13 Dec):** full verification passed on 712f3f3, `/code-review` showed no hard violations and its fixes are merged, and the PR is open.

## Items

### D28 Date spotting in Quick add (L9)
Effort high · spec L9 (added in D09) · Figma: [Quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-130) · specs it touches: capture

- [x] Rule in the domain-rules package with Seam 2 tests
- [x] Quick add offers the spotted date; the user confirms it, nothing is set by itself

### D29 Photo as record header (C3)
Effort high · spec C3 (added in D09) · Figma: [Record](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-719) · specs it touches: vehicle

- [x] Additive API change with Seam 1 and isolation tests
- [x] The record header shows the photo

### D30 Print styles
Effort low · plan §8 "Print" · Figma: none · specs it touches: none

- [x] Record page (claim pack), Recurring and Trip print on white paper, with no grain or navigation, ink outlines, and links written out in full
- [x] T29's recovery codes print cleanly

### D31 Later: riso icon set, illustration per type, dark mode
Effort low · plan §3 group F notes · Figma: none · specs it touches: none

Ask the owner at the start of M6 which of these to build now; leave the rest unticked and say so in the PR.

- [x] Custom riso icon set
- [x] One illustration per Type
- [ ] Dark mode ("riso at night"), changing only `globals.css`: left out by the owner's choice (12 Dec)

## Milestone done

- [x] Every item above is ticked (or D31's parts left out by the owner's choice), with the shared boxes from the README
- [x] `/code-review` shows no hard violations; `graphify update .` run
- [x] PR open with screenshots and the owner's review answers
