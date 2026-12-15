# Security policy

## Reporting a vulnerability

Please report it privately through GitHub: <https://github.com/Mohaned178/Omniva/security/advisories/new>. Do not open a public issue or pull request for a vulnerability.

Include what you found, the steps to reproduce it, and what an attacker could do with it.

## What to expect

Omniva is maintained by a small team, so we cannot promise a timeline. We aim to reply within a week, to keep you informed as we investigate, and to credit you in the advisory if you want that. We will tell you if we decide it is not a vulnerability, and why.

## In scope

The code in this repository and the official deployment, especially:

- workspace isolation: one workspace reading or changing another's data
- authentication and sessions
- file upload and scanning
- the per-workspace encryption
- user content leaking into logs or error reports

## Out of scope

- denial of service by sheer volume of requests
- findings that need a compromised device
- social engineering of users or maintainers
- issues in third-party services themselves (report those to the service)

## Testing safely

Please do not access, change or keep other people's data. Test against a local copy of Omniva (see "Run it locally" in [`README.md`](README.md)), not against the official deployment's real accounts.
