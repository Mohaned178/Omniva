# Subagent prompt for one item

Fill the `<…>` slots and send the whole text as the subagent's prompt. The subagent starts cold: everything it needs is either in this text or in a file it names.

---

You are building one item of Omniva's riso redesign: **<DNN title>** in milestone **<MN title>**.

**Where.** Work only in the worktree `<F:/Omniva/.claude/worktrees/mN-item>` on branch `<item/mN-item-slug>`; create no folders outside `F:/Omniva`. Its packages are installed and built: leave `pnpm install` alone. Commit on this branch in small commits; leave pushing, merging and pull requests to the orchestrator.

**What.** Your item, copied from `docs/design/milestones/<MN-file>.md`:

<the item's heading line, notes and boxes, verbatim>

On top of these boxes, every rule in `docs/design/milestones/README.md` ("Every item, on top of its own boxes") holds. A redesign changes how a page looks, never what it does.

**Read first.** `AGENTS.md`, `CLAUDE.md`, `CODING_STANDARDS.md`; `docs/design/frontend-plan.md` <the sections the item names> and its Appendices A–D rows for this item; `docs/adr/0022-riso-visual-direction.md`; `docs/design/visual-direction.md`. Figma frames: <links>. They are exported in `docs/design/figma/` as a PNG plus a layer spec `.txt` (sizes, paddings, radii, shadows, fills as variable names, text styles, exact copy), named by node id: use those, and do not call the Figma MCP (the account's quota is tiny). The bar is a 100% match with Figma: where the plan and Figma disagree on look or copy, Figma wins; the plan still decides behaviour Figma does not show. This project has a knowledge graph: run `graphify query "<question>"` before your first grep or source-file read, and read raw files only for lines the graph or an earlier read located.

**Owner decisions for this milestone:** <answers from step 4, or "none">.

**How.** Test-first with the `mattpocock-skills:tdd` skill, one box at a time, at the highest seam that fits (Seam 3 Playwright journeys for most pages; Seam 2 for domain rules; Seam 1 plus an isolation test for any API addition, with row-level security in the same migration for any new workspace-owned table). The existing specs this item touches: <specs>. Change them only where wording or a step changes; keep every assertion as strong as it was. All copy goes in `apps/web/messages/en.json`; colours come from the CSS variables in `globals.css`.

**Test environment.** Use only your own database and Redis index, set in all four variables:
- `TEST_DATABASE_URL` and `DATABASE_URL`: `postgresql://omniva:omniva@localhost:55432/<omniva_test_mN_item>`
- `TEST_REDIS_URL` and `REDIS_URL`: `redis://localhost:56379/<index>` Run Seam 1 in batches of 3–4 files. Before any Seam 3 run, take the shared lock file `F:/Omniva/.claude/worktrees/seam3.lock.txt`: when it reads `free`, write your lane name (`echo <item> > F:/Omniva/.claude/worktrees/seam3.lock.txt`) and read it back to confirm; while it names another lane, wait and retry every 60 s. Release it when the run ends, pass or fail: `echo free > F:/Omniva/.claude/worktrees/seam3.lock.txt`. Run Playwright with `--workers=1`.

**Finish.** Lint your changed files, run the type checks, the tests you wrote and every spec listed above on phone, tablet and desktop, then `graphify update .`. Capture screenshots of each changed page at the three sizes into `docs/design/screenshots/<mN>/<item>/`.

Report back: each box with how it is met and the test that proves it; the commands you ran and their results; any choice you made where the plan was silent; anything left undone and why.
