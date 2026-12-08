# M6 Ideas and polish

[GitHub milestone 6](https://github.com/Mohaned178/Omniva/milestone/6) · branch `milestone/m6-ideas-and-polish` · starts after M5 is merged

The ideas the owner approved into the spec in D09, print styles, and the parked "later" items.

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D28, D29, D30 | each needs only earlier milestones |
| 2 | D31 | parked: build it only once the owner says yes at the start of M6 |

## Items

### D28 Date spotting in Quick add (L9)
Effort high · spec L9 (added in D09) · Figma: [Quick add](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=7-130) · specs it touches: capture

- [ ] Rule in the domain-rules package with Seam 2 tests
- [ ] Quick add offers the spotted date; the user confirms it, nothing is set by itself

### D29 Photo as record header (C3)
Effort high · spec C3 (added in D09) · Figma: [Record](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=11-719) · specs it touches: vehicle

- [ ] Additive API change with Seam 1 and isolation tests
- [ ] The record header shows the photo

### D30 Print styles
Effort low · plan §8 "Print" · Figma: none · specs it touches: none

- [ ] Record page (claim pack), Recurring and Trip print on white paper, with no grain or navigation, ink outlines, and links written out in full
- [ ] T29's recovery codes print cleanly

### D31 Later: riso icon set, illustration per type, dark mode
Effort low · plan §3 group F notes · Figma: none · specs it touches: none

Ask the owner at the start of M6 which of these to build now; leave the rest unticked and say so in the PR.

- [ ] Custom riso icon set
- [ ] One illustration per Type
- [ ] Dark mode ("riso at night"), changing only `globals.css`

## Milestone done

- [ ] Every item above is ticked (or D31's parts left out by the owner's choice), with the shared boxes from the README
- [ ] `/code-review` shows no hard violations; `graphify update .` run
- [ ] PR open with screenshots and the owner's review answers
