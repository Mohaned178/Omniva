# The interface looks like a risograph print on cream paper

The product owner chose the look over seven rounds of mockups (`docs/design/visual-direction.md`): warm cream paper with a faint dot texture, riso teal as the one colour that means "you can press this", one riso ink per life area, 2px near-black outlines on cards and controls, a bold display grotesk (Bricolage Grotesque) for headings and Plus Jakarta Sans for everything else, and a left sidebar. Bright inks are fills only; text uses each ink's deep shade, so every pair meets WCAG 2.2 AA. We chose this over a neutral SaaS theme, a dark theme and a minimal list layout, all of which the owner rejected as either cold or unfinished.

The colours live as semantic CSS variables in `apps/web/src/app/globals.css`; components use the variables, never raw hex values, so a later dark theme ("riso at night") replaces the variables alone. Productivity takes burgundy `#914E72`, so teal keeps its single meaning.

## Consequences

- Status is never shown by colour alone: every status pill carries words and an icon.
- Mockup features the spec does not cover (the Money ahead chart, the in-app digest card, "Expected each month", "Download my data", the type chooser chips) are left out until the spec adds them.
- The phone layout replaces the sidebar with a bottom bar; it was not drawn in the mockups and is reviewed in the browser.
