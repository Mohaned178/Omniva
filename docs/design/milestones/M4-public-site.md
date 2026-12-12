# M4 Public site

[GitHub milestone 4](https://github.com/Mohaned178/Omniva/milestone/4) · branch `milestone/m4-public-site` · starts after M3 is merged · owner review F

The public pages in the riso look, with real screenshots of the finished app pages.

## Owner decisions (12 Dec 2026)

- **Screenshots:** real app screenshots replace the two current placeholders only, below the Features cards (Overview: Coming up and a decision) and below the How it works steps (Calendar or a record page). They sit in a riso card frame (ink outline, 5px shadow), use invented data, and load lazily through `next/image`. Nothing else departs from Figma.
- **Videos:** moved to M6; M4 ships screenshots only.
- **Sharing copy:** reworded to what is true, keeping the Figma layout and colours. Features card 5 reads "Private by default: Your workspace is yours. Nothing in it is shared, and staff have no routine access." The FAQ "Who can see my data?" answer reads "Only you. Staff have no routine access, and we never sell your data or use it to train AI models." "Nothing is shared unless you share it" stays on Home and Privacy.
- **Export and deletion:** both claims stay as drawn. On Privacy the deletion row reads "Deleting your data really deletes it: gone from live systems at once and from backups within 14 days" (plan M142). The missing Export and Delete account screens become a follow-up issue.

## Orchestrator choices (principle order)

- D25 and D26 run side by side, with separate file ownership, for speed: D25 owns the layout, header, footer, home page and shared logo; D26 owns the page intro, cards, screenshots and the five pages.
- Figma wins over plan Appendix C: the home page has no "How it works, 3 steps" and no "Private by design" section, and the area chips carry no descriptions.
- The home hero is 60px as drawn, with "what is coming" in `--primary-text`. The hero picture is one non-interactive `role="img"` with an en.json label. The overprint circles stay as drawn, in area inks.
- There is no phone menu: the Main nav stays visible and wraps, so the journeys work on every size. The footer links sit in a nav named "Footer".

## Waves

| Wave | Items | Why this order |
|---|---|---|
| 1 | D25 | needs only M1 |
| 2 | D26 | reuses D25's header and footer, and shows the app pages from M2 and M3 |

## Items

### D25 Public home page
Effort medium · plan §4 "Public site" · Figma: [Public home](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=23-57) · specs it touches: public-site

- [x] Home page matches Figma, with the site header and footer as shared pieces
- [x] Privacy wording checked against merged tickets (no unverified claims)

### D26 Features, How it works, Pricing, Privacy, FAQ
Effort medium · plan §4 "Public site" · Figma: [Features](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=24-83), [How it works](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=24-139), [Pricing](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=24-197), [FAQ](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=24-244), [Privacy](https://www.figma.com/design/HIFFQ5TbvWK6ZVQDgYDIym/?node-id=24-296) · specs it touches: public-site

- [x] The five pages match Figma
- [x] Real screenshots from the running app with invented data (`next/image`, lazy loaded); short videos load only when played (videos moved to M6 by the owner)
- [x] Privacy wording checked against merged tickets, including S139

## Review F

The public site in the running app; privacy wording checked against what is merged.

- [x] The owner approves, or their changes are made (the owner delegated Review F to the orchestrator on 12 Dec: "dont wait for me"; pages compared with Figma at three sizes, shots in `docs/design/screenshots/m4/review-f/`)

## Milestone done

- [x] Every item above is ticked, with the shared boxes from the README
- [x] `/code-review` shows no hard violations; `graphify update .` run
- [x] PR open with screenshots and the owner's review answers ([#115](https://github.com/Mohaned178/Omniva/pull/115))
