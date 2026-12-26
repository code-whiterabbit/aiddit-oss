# AIddit guards

**Shop Check for OpenClaw** looks at online shops by itself while your agent searches, recommends and opens them: `openclaw plugins install clawhub:@code-whiterabbit/aiddit-shop-check` ([guide](packages/aiddit-shop-check), [한국어](packages/aiddit-shop-check#한국어))

Coding agents install packages on their own. This hook stops Claude Code, Codex, Cursor, Gemini CLI, OpenCode and Pi from installing an npm or PyPI version that has a malware record.

```sh
npx -y @aiddit/install-guard@0.5.0 setup claude-code
```

It previews the settings change and asks before writing. Add `--remove` to undo. To try it without changing anything, run a check on a real malware record. The package is never installed.

```sh
npx -y @aiddit/install-guard@0.5.0 -- npm i postmark-mcp@1.0.16
```

```text
postmark-mcp@1.0.16 hold malicious_package
https://aiddit.pro/c/npm:postmark-mcp@1.0.16
https://osv.dev/vulnerability/MAL-2025-47604
```

It looks up live OSV malware records and AIddit. It does not analyze code, so malware nobody has reported yet gets through, and it does not look at transitive dependencies. Stop on **hold** (exit 2), review **verify** (3), and keep existing permission checks on **proceed** (0).

| Package | What it can stop | Data sent |
|---|---|---|
| [Install Guard](packages/install-guard) | Known malicious npm and PyPI releases in supported commands | Public name to the registry for resolution, exact package versions to OSV and AIddit, public link hostnames to AIddit, client and a random installation ID unless `--no-id` |
| [Bun scanner](packages/bun-security-scanner) | Flagged dependencies, including transitive releases supplied by Bun | Public npm names and versions, scanner identifier |
| [x402 Guard](packages/x402-guard) | Signing for flagged recipients or phishing hosts | Payee, hostname, payment terms, client and random ID. Outcome reporting includes receipt ID and transaction digest by default |
| [Shop Check](packages/aiddit-shop-check) | Online shops that stand out in public records (scam report lists, very new addresses, Korean seller filings). OpenClaw notes them while searching and answering, and pauses once before opening one | Shop hostname, marketplace store name or seller business number, step reached, your answer about an order if you give one, and once a day how long it has been installed. From 0.4.0 the service stores the shop address, step and answer, never who asked. `record: false` turns that off |
| [Check for Portage](adapters/portage) | Purchases in Portage at a store that is on a scam report list, was registered less than 90 days ago, or could not be checked | Store hostname |

Use only with public targets. Services see the connecting IP. No list is complete. The CLI skips complex shell expansions and does not inspect lockfiles. Network failures can pass through by default. Review each package's privacy and failure settings before enabling automatic checks.

## Test from source

Run `node --test packages/install-guard/test/*.js packages/x402-guard/test/*.js` with Node 22+ and `cd packages/bun-security-scanner && bun test` with Bun 1.5.0. Bun tests fetch public fixture packages with lifecycle scripts disabled.

[Security reports](SECURITY.md) · [MIT](LICENSE) · [Bundled semver license](packages/install-guard/SEMVER-LICENSE.txt)
