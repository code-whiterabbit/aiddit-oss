# AGENTS.md

Instructions for Codex CLI, Cursor and other coding agents in this repository.
`CLAUDE.md` holds the same rules in more detail. Do not let the two diverge: when you
change a rule, update both files in the same PR.

## Repository

Independent npm packages under `packages/` (no root `package.json` or workspace), plus a
Ruby check in `adapters/portage/`.

- `packages/install-guard` — `@aiddit/install-guard`: stops coding agents from installing a
  known-malicious npm or PyPI release. Tests: `cd packages/install-guard && npm test`.
- `packages/x402-guard` — `@aiddit/x402-guard`: checks x402 payees and hosts before signing.
  Tests: `cd packages/x402-guard && npm test`.
- `packages/bun-security-scanner` — `@aiddit/bun-security-scanner`: Bun install security
  scanner. Tests: `cd packages/bun-security-scanner && npx -y bun@1.5.0 test`.
- `packages/aiddit-shop-check` — `@code-whiterabbit/aiddit-shop-check`: OpenClaw plugin.
  Tests: `cd packages/aiddit-shop-check && npm test`.
- `packages/korean-shop-check` — `@code-whiterabbit/korean-shop-check`: earlier name of Shop
  Check, frozen at 0.3.1. Tests: `cd packages/korean-shop-check && npm test`.
- `adapters/portage` — `aiddit-check.rb` for Portage. Tests: `cd adapters/portage && ruby test.rb`.

CI (`.github/workflows/test.yml`, Node 22) runs the install-guard and x402-guard tests with
`node --test packages/install-guard/test/*.js packages/x402-guard/test/*.js`, the Bun
scanner tests with `npx -y bun@1.5.0 test`, and `npm pack --dry-run` in every package.

## Non-negotiables

1. Small change, test first: add the failing test, then the fix.
2. No fraud or safety scores, percentages, badges, or "safe" labels. Return facts: source,
   time checked, reason, and `unknown` when a lookup did not answer.
3. Never report a failed lookup as a pass or "no record". `proceed` (exit 0) means nothing was
   found in the covered sources, not that the target is safe. `verify` (exit 3) needs review;
   `hold` (exit 2) stops.
4. Keep README data tables, limits and "never sent" lists in step with the code, and update
   tests when behavior or wording changes.
5. Public targets and dummy data only. No secrets, private package names, or personal data in
   code, tests, docs, or commits.
6. Keep exit codes, decision strings and config keys stable; a behavior change is a version
   bump.
7. Do not push to `main`, merge PRs, or publish packages unless the user asks. Use a branch
   and open a PR with the `gh` CLI.
8. Use the `gh` CLI for GitHub reads and writes.

## Reporting

Reply briefly: files changed, commands run and their results (pass / fail / not run), what is
unverified, next step.
