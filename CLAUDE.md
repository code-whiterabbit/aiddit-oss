# CLAUDE.md

Working notes for Claude Code in this repository. Read a package's README before changing
it: each one documents what it sends, what it stores, and what it never sends.

## What is here

AIddit's open-source guards. Every directory under `packages/` is an independent npm package
with its own `package.json` and tests; there is no root `package.json` or workspace, so run
commands inside the package directory. `adapters/portage/` is a single-file Ruby check.

| Path | Package | Runtime | Tests (in that directory) |
| --- | --- | --- | --- |
| `packages/install-guard` | `@aiddit/install-guard` | Node >= 18 | `npm test` (`node --test test/*.js`) |
| `packages/x402-guard` | `@aiddit/x402-guard` | Node >= 20 | `npm test` (`node --test test/`) |
| `packages/bun-security-scanner` | `@aiddit/bun-security-scanner` | Bun 1.5.0 | `bun test` |
| `packages/aiddit-shop-check` | `@code-whiterabbit/aiddit-shop-check` (OpenClaw plugin) | Node 22+ | `npm test` (`node --test test/*.test.js`) |
| `packages/korean-shop-check` | `@code-whiterabbit/korean-shop-check` (old name of Shop Check, frozen at 0.3.1) | Node 22+ | `npm test` (`node --test test/*.test.js`) |
| `adapters/portage` | `aiddit-check.rb` | Ruby >= 3.2 | `ruby test.rb` |

## Commands CI runs (`.github/workflows/test.yml`, Node 22)

From the repository root:

```sh
node --test packages/install-guard/test/*.js packages/x402-guard/test/*.js
(cd packages/bun-security-scanner && npx -y bun@1.5.0 test)
for dir in packages/*; do (cd "$dir" && npm pack --dry-run) || exit 1; done
```

Shop Check and Korean Shop Check tests are not in CI; run `npm test` in their directories
after changing them. `npm pack --dry-run` fails when a file listed in `package.json` `files`
is missing, so keep `files` accurate.

## Rules the code must keep

- **No fraud or safety scores.** Never add a score, percentage, badge, or "safe" label. A
  result is facts from the check: the source, the time checked, the reason, and `unknown`
  when a lookup did not answer.
- **Decisions are `proceed`, `verify`, `hold`** (CLI exit codes 0, 3, 2). `proceed` means no
  record was found in the sources covered, not that the target is safe. Keep that wording in
  messages and docs. `hold` is a stop for review, not a claim of fraud.
- **Never turn a failed lookup into a pass or "no record".** If the registry, a report list,
  or the AIddit API fails, return `unknown` or state what failed. Failure settings
  (`AIDDIT_FAIL=closed`, `failMode: 'closed'`, `onVerify: 'abort'`, `AIDDIT_LINKS=off`) and the
  default that errors warn and pass are deliberate: keep them explicit, documented and tested.
  The Portage adapter deliberately holds on any lookup failure; keep it that way.
- **Data use is part of the contract.** Changing what a package sends or stores means updating
  its README (data tables, "never sent" lists, limits) in the same change. Do not add outbound
  fields, identifiers, or endpoints the README does not list. `AIDDIT_PROBE=1` marks internal
  test lookups.
- **Public targets and dummy data only.** Examples, tests and fixtures use public hosts and
  public packages (`example.com`, published npm packages). Never add credentials, private
  package names, or personal data.
- **Compatibility.** Installed hooks and plugins call these CLIs. Changing exit codes,
  decision strings, config keys or defaults affects users; treat it as a breaking change and
  bump the package version.
- Security reports go to release@aiddit.pro (`SECURITY.md`), not public issues. For an
  incorrect public listing, point to the corrections page linked in `SECURITY.md`.

## Workflow

- Fix bugs with a failing test first; keep one change per PR.
- Node tests must not reach the network: stub `fetch` or inject a fetcher. Bun tests run the
  Bun binary and fetch public fixture packages with lifecycle scripts disabled.
- Use the `gh` CLI for GitHub (issues, PRs, `gh pr checks`, `gh run view --log-failed`)
  instead of browser tools.
- Do not push to `main`. Work on a branch and open a PR; wait for the Package tests workflow
  before asking for review.
- Do not merge PRs or publish packages (`npm publish`) unless the user asks.
- Before finishing, check that `git status` and `git diff --stat` show only intended files.

## Reporting

Keep replies short and factual: files changed, commands run with their result
(pass / fail / not run), what could not be verified, and the next step.
