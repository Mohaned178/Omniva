# Riso redesign milestones

The riso redesign after D00, in six milestones, then M7 (fixes from the end-to-end user test of 14 Dec 2026) and M8 (a free public launch, and the repository made ready for others). They replace the old sub-issues D01–D31 (#75–#105) and the support-access ticket (#106), which are closed. D00 stays as its own PR (#108, issue #74).

The plan file is still the reference for *how* each page looks and behaves: `docs/design/frontend-plan.md` (sections 2, 3, 4, 8 and Appendices A–D). These files say *what* each milestone builds and in what order. Run a milestone with `/implement-milestone` (or `/implement-milestone M3`).

| Milestone | File | Items | Starts after | Owner review |
|---|---|---|---|---|
| [M1 Foundation](https://github.com/Mohaned178/Omniva/milestone/1) | [M1-foundation.md](M1-foundation.md) | D01–D09 | D00 (#108) merged | B |
| [M2 Main pages](https://github.com/Mohaned178/Omniva/milestone/2) | [M2-main-pages.md](M2-main-pages.md) | D10–D17 | M1 | C, D |
| [M3 Supporting pages](https://github.com/Mohaned178/Omniva/milestone/3) | [M3-supporting-pages.md](M3-supporting-pages.md) | D18–D24, S139 | M2 | E |
| [M4 Public site](https://github.com/Mohaned178/Omniva/milestone/4) | [M4-public-site.md](M4-public-site.md) | D25–D26 | M3 | F |
| [M5 Missing screens](https://github.com/Mohaned178/Omniva/milestone/5) | [M5-missing-screens.md](M5-missing-screens.md) | D27, D27b | M4 (its Figma part can run any time) | G |
| [M6 Ideas and polish](https://github.com/Mohaned178/Omniva/milestone/6) | [M6-ideas-and-polish.md](M6-ideas-and-polish.md) | D28–D31 | M5 | – |
| [M7 Fixes from the user test](https://github.com/Mohaned178/Omniva/milestone/7) | [M7-user-test-fixes.md](M7-user-test-fixes.md) | U01–U14 | M6 | H |
| [M8 Free public launch](https://github.com/Mohaned178/Omniva/milestone/8) | [M8-free-public-launch.md](M8-free-public-launch.md) | V01–V10 | M7 | I |

## How a milestone runs

- **One branch, one PR.** Branch `milestone/mN-slug` from `main`; one pull request assigned to the GitHub milestone. The milestone closes when the owner merges it.
- **Items in waves.** Each file lists its items and the waves they run in. Items in one wave are independent and can be built in parallel; a wave starts when the one before it is merged into the milestone branch.
- **Progress lives in the file.** Each item's checkboxes are ticked in its milestone file, on the milestone branch, as the item lands. An item is done when all its boxes and the shared ones below are ticked.
- **The owner reviews the design.** At each review point the orchestrator first compares the pages with their Figma frames and fixes what differs; then the owner checks screenshots at three sizes and the running app against Figma, and approves or asks for changes, before the PR is opened.

## Every item, on top of its own boxes

These were in every old sub-issue; the full text is the plan's §8 "Definition of done".

1. Matches its Figma frames at desktop width; phone and tablet follow plan §2 and §8.
2. No raw hex in components; no hard-coded strings (all copy in `messages/en.json`).
3. Loading, error and empty states exist for any data it shows.
4. Lint, type checks and all three seams pass; axe reports nothing on phone, tablet and desktop.
5. Keyboard-only pass done; screenshots at three sizes captured for the PR.
6. Nothing the page did before is lost (plan Appendix B); no left-out feature crept in.
7. A redesign changes how a page looks, never what it does. Any API addition is additive, with a Seam 1 test and the isolation suite passing.

## Shared links

- Figma file "Omniva — App pages": `https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/`. Frame links in the milestone files use its `node-id`.
- "Specs it touches" names the existing Seam 3 journeys in `apps/web/e2e/` that must keep passing; change them only where wording or a step changes, never weaken an assertion.
