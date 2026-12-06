# Omniva visual direction

**Status:** Chosen by the product owner, 29–30 November 2026, recorded as ADR 0022. **Superseded for page layouts on 6 December 2026 by the Figma file "Omniva — App pages"** (https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym): build from Figma, and read ADR 0022's update for what changed (white section cards, ink offset shadows, paper grain, card-title icons, the mascot, a simpler Calendar). The palette, type and rules below still hold.
**Design canvas (live, private to the owner):** https://claude.ai/artifact/SYQKMoKtquGgKXLbrp1zBN. The "Explorations" tab holds the rounds; the "App pages" tab holds every page.
**Offline copies:** `docs/design/mockups/`. The `.dc.html` files are the canvas's artboard sources. They render only inside the design canvas, but their markup and inline styles hold every colour, size and piece of copy.

Read this before designing or restyling any screen. The choice took seven rounds, and each section below says what was rejected so later work does not repeat it.

## 1. The decision in one paragraph

Omniva looks like a **risograph print on cream paper**: warm cream background with a faint dot texture, **riso teal** as the one action colour, a family of riso inks that give each life area its own colour, **2px near-black outlines** on cards and controls, halftone dots and overlapping "overprint" shapes for a few illustrated moments, and a bold **display grotesk** for headings. The layout is **rich, not minimal**: a left sidebar, a big decision card, a timeline of the coming days, lists with small illustrations, and tinted area cards.

## 2. How we got here (what was rejected and why)

The owner is not a UI/UX specialist. They decide by **looking at mockups**, not by reading descriptions, so show options visually.

| Round | What was shown | Verdict |
|---|---|---|
| 1 | Three directions: A "Paper" (cream, serif, top bar), B "Studio" (cool grey SaaS, sidebar), C "Dusk" (dark) | None liked |
| 2 | Six colour moods (Ocean, Fresh, Sunset, Lavender, Rainbow, Midnight) on one mini layout | **Sunset** (warm coral) picked |
| 2b | Full Overview in Sunset, colourful letter icons, many boxes | Layout disliked |
| 3 | Six layout sketches (feed, week-first, tiles, bento, list+detail, bottom bar) | None liked |
| 4 | Calm "Today" list (Things 3 / Todoist style), after research into well-liked organiser apps | **Too simple** |
| 5 | "Rich but organised": hero decision card, week strip, money card, area cards with real icons | Closer. Then the owner asked for **cream paper** and **riso teal** instead of coral |
| 5b | Sidebar replaced by a top bar | **Rejected; sidebar restored** |
| 6 | "Advanced": riso texture, display font, illustrations, 14-day timeline, money chart, digest card | **Chosen** |
| 7 | "Moderate and fancy": same style with half the sections | Liked less than Advanced |

What the owner wants, as the rounds showed:
- Too simple reads as unfinished. Rich content and visual moments are welcome.
- Personality comes from texture, illustration and a characterful heading font, not from more boxes.
- A left sidebar, not a top bar.
- Cream paper and riso teal, not coral or cool grey.

## 3. Colour

Every colour has a job. Bright riso inks are **fills, never text**; text uses the "deep" shade of the same ink.

### Base

| Token | Hex | Job |
|---|---|---|
| paper | `#F5EFE3` | Page background, with a dot texture: `radial-gradient(rgba(43,38,32,.045) 1px, transparent 1.2px)` at `6px 6px` |
| paper-raised | `#FBF7EE` | Sidebar, header and footer bands |
| card | `#FFFDF8` | Cards and inputs |
| ink | `#2B2620` | Text, outlines, the selected nav item's background. Never pure black |
| ink-muted | `#4E463C` | Secondary text |
| ink-faint | `#6B6155` | Small uppercase labels |
| line-soft | `#E4D9C4` / dashed `#CDBFA6` | Dividers inside cards |

### Action (riso teal)

| Token | Hex | Job |
|---|---|---|
| accent | `#00838A` | Primary buttons, the decision card, selected states. White text passes (about 4.6:1) |
| accent-text | `#006A70` | Teal links and text on cream |
| accent-deep | `#00585D` | Text on light teal, and the hover state |
| accent-tint | `#CDE9E8` | Light teal fills |

Rule: **teal means you can press it.** Do not use it for decoration.

### Status (always with words and an icon, never colour alone)

| Status | Fill | Text | Meaning |
|---|---|---|---|
| soon | `#FFE9B0` | `#6B4A00` | Due within about 7 days |
| overdue / decide now | `#FCD9DC` | `#A3122A` | Passed, or needs a decision. Riso red ink is `#F15060` |
| done / good | `#C9EEDA` | `#0B6B3A` | Kept, renewed, delivered |
| later | `#EDE4D2` | `#4E463C` | Nothing urgent |

### Area inks (one per life module; icon fill, tint for cards, deep for text)

| Area | Ink | Tint | Deep |
|---|---|---|---|
| Documents | teal `#00838A` | `#CDE9E8` | `#00585D` |
| Assets | sunflower `#FFB511` | `#FFE9B0` | `#6B4A00` (dark text on the ink) |
| Subscriptions | fluorescent pink `#FF48B0` | `#FFD3EA` | `#A3135F` |
| Finance | green `#00A95C` | `#C9EEDA` | `#0B6B3A` |
| Home | orange `#FF6C2F` | `#FFDCCB` | `#9A3B0C` |
| Travel | blue `#0078BF` | `#CFE3F3` | `#005A8F` |
| Social | purple `#765BA7` | `#E3DAF2` | `#4F3A7A` |
| Productivity | not settled (the mockups reuse teal) | | |

Open: Productivity needs its own ink. The riso range suggests burgundy `#914E72`.

## 4. Type

- **Headings:** Bricolage Grotesque, weight 800, with tight letter-spacing (−0.02 to −0.04em). Page titles 44–46px, card titles 20–22px, the home-page hero 72px.
- **Body and UI:** Plus Jakarta Sans 400–800. Body 15px, secondary 13–14px, small uppercase labels 11–12px at weight 800 with 0.1em tracking.
- One accent word in a heading may be teal or an area's deep ink, for example "Good morning. **One decision**, two renewals."

## 5. Shape, texture and illustration

- **Outlines:** 2px `#2B2620` on cards, buttons, inputs and pills. This is the printed look; keep it.
- **Radius:** cards 20–24px, buttons and inputs 12–14px, pills fully round.
- **Hover:** lift by 2px with a solid `0 3px 0 #2B2620` shadow. No soft blurry shadows; resting shadows are solid ink offsets (ADR 0022, 6 December update).
- **Halftone:** white dots on ink fills (`radial-gradient(rgba(255,255,255,.15) 1.3px, transparent 1.5px)` at about 9px), on the decision card and the tinted area cards.
- **Overprint illustrations:** simple shapes in two or three inks with `mix-blend-mode: multiply`, plus a slightly offset outline, which reads as riso misregistration. They are used for the logo (teal and sunflower circles), the decision card, the digest card, record headers (the car), the sign-in poster and empty states.
- **Avoid:** gradients, emoji, more than two bright inks touching, large blocks of fluorescent pink, pure black.
- **One loud element per screen**, usually the teal decision card. Everything else is quieter.

## 6. Layout and navigation

- **Left sidebar, 248px:** the logo; Overview, Inbox (with a sunflower count badge) and Calendar; "Your areas", each with its ink square and record count; Settings at the bottom. The selected main item is an ink-filled pill, and the selected area takes that area's tint with an outline.
- **Content:** fluid, with a 5-column grid for side-by-side cards (3 + 2).
- **Phone (not drawn yet):** the sidebar becomes a bottom bar and cards stack.

## 7. Page inventory (mockups)

| Page | File | Key ideas |
|---|---|---|
| Overview | `mockups/overview-chosen.dc.html` | Greeting with a teal accent; decision card (Keep it / I cancelled it / Ask me Friday, then a confirmation with Undo); digest card; next 14 days timeline (circle = event, diamond = key date); Coming up with riso thumbnails; Money ahead chart; tinted area cards with a 12-week strip; What changed, with Undo |
| Calendar | `mockups/app/Calendar.dc.html` | Month grid, Monday first, weekends shaded; **events = solid ink tag, key dates = dashed tint tag with a diamond**; area chips and a type filter; selected-day panel; a key explaining the tags |
| Area page | `mockups/app/Area.dc.html` | Tinted header with the area icon; summary cards; a table of records (name, next date with status pill, cost, reminder); Archived link |
| Record page | `mockups/app/Record.dc.html` | Illustrated header with type and state pills, Edit and Archive; Important dates with reminders; Details; History timeline (Omniva changes carry Undo); Files; Connected items |
| New record form | `mockups/app/RecordForm.dc.html` | Type chooser; fieldsets (basics, dates and reminders, extras); the suggested reminder shown openly and editable; a friendly validation message; a live preview |
| Settings | `mockups/app/Settings.dc.html` | Notifications (daily email, weekly digest, quiet hours, a suggestions switch); email delivery status; time zone; account; your data |
| Sign in | `mockups/app/SignIn.dc.html` | A teal riso poster with the promise, next to the form card; a privacy line |
| Public home | `mockups/app/Landing.dc.html` | Hero with floating example cards; 8 areas; 3 steps; "Private by design" (EU storage, per-workspace encryption, no routine staff access, from the ADRs); call to action; footer |

All names, dates and amounts in the mockups are invented examples.

## 8. Rules from the approved documents that the design must keep

- Calm: no streaks, badges for effort, guilt notifications or engagement tricks; digests over noise.
- **Ask, never assume:** Omniva never marks a commitment paid, cancelled or ended by itself. This is why the decision card exists.
- Money is **projected, never "paid"** (ADR 0003). Label it "expected".
- Calendar: events and key dates **together but visually distinct**.
- Reminder defaults are **visible and editable**.
- Automatic changes are shown and **undoable**.
- Accessibility: WCAG 2.2 AA contrast, 44px touch targets, real buttons and labels, status never by colour alone.
- Direction-neutral styling (logical properties), so the Arabic interface can follow later.

## 9. Open questions (settle these before building)

1. **Beyond the current spec; the owner must decide each one:**
   - Overview "Money ahead" chart
   - Overview weekly digest card (the spec has the digest as an email)
   - Area page "Expected each month"
   - Settings "Download my data"
   - The form's type chooser chips
   For each, either leave it out for now or add it to the spec first.
2. An ink for Productivity.
3. Phone layout.
4. Dark mode ("riso at night"): planned, not designed.
5. A custom icon set in one riso style (thick outline plus ink fill). The mockups use simple stroke icons and letters.
6. Ideas the owner may add later, all within the spec: a quick capture box, an Inbox nudge, at most two digest suggestions, empty states with illustrations, a quiet-hours indicator, a workspace switcher, and workspace filters on the calendar.

## 10. Next steps when building

1. Record the decision as an ADR in `docs/adr/`.
2. Put the tokens above into `apps/web/src/app/globals.css` as semantic CSS variables. It uses shadcn/ui theme tokens on Tailwind.
3. Load the two fonts with `next/font`.
4. Restyle the shared components (button, card, badge or pill, input, select, sidebar shell), then the pages in this order: Overview, Calendar, area list, record, form, settings, auth, public.
5. Keep the axe accessibility checks in the Seam 3 browser tests green.
6. Work on a branch of its own (for example `design/riso-theme`), not on a ticket branch.
