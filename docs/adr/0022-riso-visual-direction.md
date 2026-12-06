# The interface looks like a risograph print on cream paper

The product owner chose the look over seven rounds of mockups (`docs/design/visual-direction.md`): warm cream paper with a faint dot texture, riso teal as the one colour that means "you can press this", one riso ink per life area, 2px near-black outlines on cards and controls, a bold display grotesk (Bricolage Grotesque) for headings and Plus Jakarta Sans for everything else, and a left sidebar. Bright inks are fills only; text uses each ink's deep shade, so every pair meets WCAG 2.2 AA. We chose this over a neutral SaaS theme, a dark theme and a minimal list layout, all of which the owner rejected as either cold or unfinished.

The colours live as semantic CSS variables in `apps/web/src/app/globals.css`; components use the variables, never raw hex values, so a later dark theme ("riso at night") replaces the variables alone. Productivity takes burgundy `#914E72`, so teal keeps its single meaning.

## Consequences

- Status is never shown by colour alone: every status pill carries words and an icon.
- Mockup features the spec does not cover (the Money ahead chart, the in-app digest card, "Expected each month", "Download my data", the type chooser chips) are left out until the spec adds them.
- The phone layout replaces the sidebar with a bottom bar; it was not drawn in the mockups and is reviewed in the browser.

## Update, 6 December 2026: Figma is the design

The owner redrew every page in the Figma file "Omniva — App pages" (https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym) and chose it as the design to build, over the November mockups. The riso palette, fonts, outlines and sidebar above stand. The owner changed these, by looking at side-by-side versions:

- **Section cards are white.** Tinted section cards were tried and removed; tints stay only where colour carries meaning (area cards, area and record headers, summary tiles, status pills, the Inbox reminder).
- **Chunky ink offset shadows** (solid `#2B2620`, no blur): 5px on cards, 3px on rows and buttons. A "light mix" of a cartoon style; the full cartoon style was rejected as less trustworthy.
- **Paper grain** replaces the dot texture on the page background. Halftone dots, print offset on headings and doodles were not chosen.
- **A small line icon before each card title**, in ink, never teal.
- **A mascot** (a sunflower-yellow character holding a ticked calendar) appears only on the welcome screen, success messages and empty states. Never on everyday lists or forms, and never next to bad news.
- **The Calendar is simpler:** month grid, the selected day, a one-line legend and two dropdown filters.
