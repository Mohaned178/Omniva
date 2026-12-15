# Contributing to Omniva

Thanks for wanting to help. Omniva is a Personal Life Management Platform, and it is built to be calm, reliable and private, so changes are judged by those three things first.

## Set up

Follow "Run it locally" in [`README.md`](README.md). You need Node.js 24, pnpm 11 and Docker.

## Branches and pull requests

- `main` is protected. Work on a branch and open a pull request; one change per pull request.
- Keep commits small, with imperative messages that say why.
- A pull request needs green CI before it is reviewed. Run the checks below first so CI has no surprises.
- Fill in the pull request template, and link the issue with `Closes #<number>`.

## Tests: the three seams

Write the test first. Test behaviour that a user or an outside system can observe, at the highest seam that fits (`CODING_STANDARDS.md` section 11, and "Testing Decisions" in `docs/specs/0001-omniva-mvp.md`).

| Seam | What it covers                                                             | Command            |
| ---- | -------------------------------------------------------------------------- | ------------------ |
| 1    | The `/v1` API and the worker, on real PostgreSQL and Redis (Docker)        | `pnpm test:seam1`  |
| 2    | The pure domain-rules package: no framework, no I/O                        | `pnpm test:seam2`  |
| 3    | Playwright browser journeys, with axe accessibility checks                 | `pnpm test:seam3`  |

`pnpm test` runs all three. Also run `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `pnpm check:generated` and `pnpm check:migrations`.

Seam 1 is the heavy one. On a machine with little memory, run it in batches by passing test files, for example `pnpm --filter @omniva/api test:seam1 test/seam1/<some-file>.test.ts`, and stop the Docker services you are not using. CI runs Seam 1 as five parallel shards.

## Rules of the project

- [`CODING_STANDARDS.md`](CODING_STANDARDS.md): SOLID, module boundaries, workspace isolation, privacy and testing. Please read it before writing code.
- [`GLOSSARY.md`](GLOSSARY.md): the project's words. A new domain term goes into the glossary before code uses it.
- [`docs/adr/`](docs/adr/): decisions already made. A change that contradicts an ADR needs a new ADR first, discussed in an issue.
- A new workspace-owned table gets its row-level security policy in the same migration, and a new endpoint gets an isolation test.
- Never put user content in logs or error reports.

## Security problems

Do not open a public issue. Follow [`SECURITY.md`](SECURITY.md).

## Licence

Omniva is licensed under the [GNU AGPL-3.0](LICENSE). By contributing, you agree that your contribution is licensed under the same terms.
