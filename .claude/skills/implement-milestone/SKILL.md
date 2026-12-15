---
name: implement-milestone
description: Build the next milestone (or the one named, e.g. "M3") end to end, from its plan file to a green PR.
disable-model-invocation: true
argument-hint: "[1–8]"
---

# Implement a redesign milestone

The milestone files in `docs/design/milestones/` are the requirements: the README says how milestones run and holds the boxes every item shares; each `MN-*.md` lists its items, waves, boxes and owner reviews. `docs/design/frontend-plan.md` is the reference for how each page looks and behaves. You are the **orchestrator**: you plan, judge, merge and talk to the owner; subagents do the legwork, so your context stays free for judgement across the whole milestone. Run the steps in order; each ends on its done line.

| Work | Who | Step |
|---|---|---|
| Brief per item (endpoints, specs, plan rows, frames) | `Explore` subagent, one per wave | 3 |
| Building an item | `sonnet` subagent per item, up to three at once, in the background | 5 |
| Fixing differences from Figma, and the owner's requested changes | `sonnet` subagent per page | 6 |
| Screenshots at three sizes | `sonnet` subagent | 6 |
| Full local verification, fixing what fails | `sonnet` subagent | 7 |
| Standards and Spec review | `mattpocock-skills:code-review` (runs its own subagents) | 7 |
| Watching CI and fixing a red run | `sonnet` subagent, in the background | 8 |
| Gate, owner questions, comparing screenshots with Figma, reviewing diffs, merging, ticking boxes, the PR | you | all |

Every subagent prompt carries the graphify rule from `AGENTS.md`, its worktree path, its own test database and Redis index, and the report it must return. Wait for background subagents' notifications instead of polling them.

## 1. Pick the milestone

- List milestones: `gh api "repos/Mohaned178/Omniva/milestones?state=all" --jq '.[] | "\(.number) \(.title) \(.state)"'`.
- For any open milestone whose PR is merged (`gh pr list --state merged --search "milestone:\"<title>\""`), close it (`gh api -X PATCH repos/Mohaned178/Omniva/milestones/<n> -f state=closed`).
- Take the milestone named in the arguments ("1", "M1" and "m1" all mean M1 Foundation), or else the lowest-numbered open one.
- Check its gate, the "starts after" line of its file: the milestone before it is closed (for M1, PR #108 is merged). An open gate stops here: tell the owner what is blocking.

Done when one milestone is chosen and its gate holds.

## 2. Open the milestone branch

Everything lives in one folder, `F:\Omniva` (the owner's choice, 14 Dec 2026): the milestone branch is checked out there, and item lanes are worktrees inside it, under `F:\Omniva\.claude\worktrees\` (ignored by Git). Never create folders beside it on F:. The owner keeps uncommitted files there (`handbook/`, `omniva-tickets-guide.pdf`, an `eslint.config.js` line, a deleted `.claude/CLAUDE.md`): leave them as they are, and never stage them.

- Run `git status`, `git worktree list` and `git branch -a`. If `milestone/mN-slug` exists, check it out in `F:\Omniva` and merge `origin/main` into it; otherwise `git fetch origin && git checkout -b milestone/mN-slug origin/main`. A checkout that would overwrite the owner's files stops here: ask them.
- In `F:\Omniva`: `pnpm install`, `pnpm --filter @omniva/api db:generate`, `pnpm build:packages`.
- Start Docker services if they are down: `docker compose up -d postgres redis mailpit minio clamav` from `F:\Omniva`, then wait for healthy.

Done when `pnpm --filter @omniva/web typecheck` passes in `F:\Omniva`.

## 3. Load the context

Read the README, the milestone file and `CODING_STANDARDS.md` in full yourself. Then spawn one `Explore` subagent per wave (thoroughness "medium") to brief each unticked item: its plan sections (the file names them), its rows in plan Appendices A–D, what its Figma frames show, the endpoints it calls, the components and pages it changes (via `graphify query` first), and the Seam 3 specs it touches. Read its report, and look at a frame yourself (its PNG in `docs/design/figma/`, or the Figma file in Chrome) only where the brief leaves a question.

Done when you can list, for every unticked item, its boxes, the endpoints it calls and the Seam 3 specs it touches.

## 4. Ask the owner once, up front

Gather every decision the milestone file leaves to the owner (D09's Figma extras, D31's parts, a gap the plan does not settle) and ask them in one `AskUserQuestion` batch. Settle any other ambiguity by the principle order in CLAUDE.md and note the choice for the PR.

Done when no item is waiting on an answer.

## 5. Build wave by wave

For each wave in the file, take its items with unticked boxes:

1. **Worktrees, one at a time.** For each item: `git worktree add F:/Omniva/.claude/worktrees/mN-<item> -b item/mN-<item>-slug milestone/mN-slug`, then `pnpm install` and `pnpm build:packages` there, finishing one before starting the next (parallel installs stall).
2. **Dispatch.** Spawn one subagent per item with `model: sonnet`, the item's effort, and `run_in_background: true`, at most three at a time. Write each prompt from [`subagent-prompt.md`](subagent-prompt.md).
3. **Review each result** against the item's boxes, the README's shared boxes and `CODING_STANDARDS.md`: read the diff (`git diff milestone/mN-slug...item/…`) and its test output. Send fixes back with `SendMessage` until every box holds.
4. **Merge** each finished item into the milestone branch in `F:\Omniva` (`git merge --no-ff item/…`), resolving conflicts (often `messages/en.json` and `globals.css`) so both sides survive. Tick the item's boxes in the milestone file and commit. Remove the item worktree and branch.
5. **Push** the milestone branch (`git push -u origin milestone/mN-slug`).

Done when every item in the wave is merged and ticked and the milestone branch typechecks. Then start the next wave.

## 6. Owner review against Figma

The owner checks that the pages look like the Figma design, so they see them only once they already match. For each review point in the file:

1. A `sonnet` subagent captures phone (Pixel 7), tablet (iPad) and desktop screenshots of every page the milestone changed with the Playwright screenshot script, into `docs/design/screenshots/mN/`, and commits them.
2. Compare them yourself with the Figma frames (the PNG and layer spec in `docs/design/figma/`, or the Figma file in Chrome; the Figma MCP is capped) and plan §2 and §8. The bar is a 100% match. Hand each difference to a `sonnet` subagent on an item worktree, as in step 5, review and merge it, and capture again.
3. Start the running app yourself with `run_in_background` against the milestone database (see Gotchas), so it outlives any subagent. Show the owner each page's screenshot beside its Figma frame link, give them the URL, and ask with `AskUserQuestion` whether it matches the design.
4. Hand each change they ask for to a `sonnet` subagent the same way, then show them again.

Done when the owner has approved every review point and its box in the file is ticked.

## 7. Verify and review

- Spawn one `sonnet` subagent (effort high) in `F:\Omniva` to run lint on the changed files, type checks, Seam 2, Seam 3 on phone, tablet and desktop, and Seam 1 in batches of 3–4 files if the API changed; then `graphify update .`. It fixes what fails without weakening any test, commits, and reports each command with its result and each fix. Review its fixes as you review an item.
- Run the `mattpocock-skills:code-review` skill from `origin/main`, with the milestone file as the spec. Hand the hard violations to a `sonnet` subagent to fix, then re-run the verification for what it touched.

Done when everything passes and the Standards and Spec reports show no hard violations; each judgement call is fixed or written down for the PR.

## 8. Open the pull request

- Tick the "Milestone done" boxes that now hold, commit, push.
- Open the PR with `/pr` shaping the body: `gh pr create --base main --head milestone/mN-slug --milestone "<milestone title>"`. The body lists each item with its boxes, the screenshots, the owner's review answers and every ambiguity choice.
- Spawn a `sonnet` subagent in the background to watch the CI run (see Gotchas). On a red run it reads `gh run view <id> --log-failed`, re-runs the known flake once, otherwise fixes the cause, verifies locally, pushes once and watches again. It reports the final run's result and every fix, which you review.

Done when CI is green. Report the PR link and what the owner should look at. The owner merges; the next run of this skill closes the milestone in step 1.

## Gotchas

- **Your own test database and Redis index.** Milestone branch in `F:\Omniva`: `omniva_test_mN`, Redis index 11. Each item gets `omniva_test_mN_<item>` and its own index (12, 13, 14 for the three lanes). Set both `TEST_DATABASE_URL`/`TEST_REDIS_URL` and, for Seam 3 and the running app, `DATABASE_URL`/`REDIS_URL` (`postgresql://omniva:omniva@localhost:55432/<db>`, `redis://localhost:56379/<n>`). The test setup creates a missing database. Mailpit's web page is on port 58025.
- **Memory.** A full Seam 1 run, Playwright and the API together get killed for low memory. Seam 1 runs in batches of 3–4 files, and only one Seam 3 run at a time across all lanes: hold the lock file `F:/Omniva/.claude/worktrees/seam3.lock.txt`: it holds `free` or the lane name; take it by writing your lane name when it reads `free` and reading it back, release it with `echo free > F:/Omniva/.claude/worktrees/seam3.lock.txt`. Never mkdir/rmdir or delete a lock: the safety check stops subagents from deleting, and a lock they cannot release blocks every lane. Don't restart a command the harness killed.
- **Stale packages.** After any merge from `main`, run `db:generate` and `build:packages` before tests; after a schema or controller change, run `pnpm generate` or CI's "generated … up to date" step fails.
- **CI.** A full run takes about 26 minutes and only the newest run per PR survives, so push once and wait: `until [ "$(gh api repos/Mohaned178/Omniva/actions/runs/<id> --jq .status)" = "completed" ]; do sleep 60; done` in the background. The Seam 1 test "refuses to sign in until the email address is verified…" is a known flake: re-run with `gh run rerun <id> --failed` before debugging it.
- **Push fails with a 500.** Use `git -c credential.helper= -c 'credential.helper=!gh auth git-credential' push -u origin <branch>`.
- **One `<nav>` element.** The e2e specs find links via `getByRole('navigation')` on every size; lay one nav out with CSS per size.
- **Accessible names are substring-matched.** `getByLabel('Area')` also matched "Your areas": keep decorative group titles out of accessible names.
- **Colour.** Bright inks are fills; text uses the deep shade. Teal means pressable. The focus ring is ink. Section cards are white; tints only where they carry meaning. CSS variables from `globals.css`, never raw hex.
- **Wording.** "Overdue" belongs to Tasks only. Money is "expected", never "paid". Omniva asks; it never marks a thing cancelled or ended by itself. A new domain term goes through `/domain-modeling` into `GLOSSARY.md` before code uses it.
