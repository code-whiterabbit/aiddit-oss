# AIddit guards

Check public packages before an agent installs them. This command runs the checker only and leaves the target uninstalled.

```sh
npx -y @aiddit/install-guard@0.4.1 -- npm i lodash@4.17.21
```

[Try a lookup with no Node installation](https://aiddit.pro/c/npm:lodash@4.17.21?src=npm). Stop on **hold** (exit 2), review **verify** (3), and keep existing permission checks on **proceed** (0).

| Package | What it can stop | Data sent |
|---|---|---|
| [Install Guard](packages/install-guard) | Known malicious npm and PyPI releases in supported commands | Public name to the registry for resolution, exact package versions or public link hostnames to AIddit, client and optional installation ID |
| [Bun scanner](packages/bun-security-scanner) | Flagged dependencies, including transitive releases supplied by Bun | Public npm names and versions, scanner identifier |
| [x402 Guard](packages/x402-guard) | Signing for flagged recipients or phishing hosts | Payee, hostname, payment terms, client and random ID. Outcome reporting includes receipt ID and transaction digest by default |

Use only with public targets. Services see the connecting IP. No list is complete. The CLI skips complex shell expansions and does not inspect lockfiles. Network failures can pass through by default. Review each package's privacy and failure settings before enabling automatic checks.

## Test from source

Run `node --test packages/install-guard/test/*.js packages/x402-guard/test/*.js` with Node 22+ and `cd packages/bun-security-scanner && bun test` with Bun 1.5.0. Bun tests fetch public fixture packages with lifecycle scripts disabled.

[Security reports](SECURITY.md) · [MIT](LICENSE) · [Bundled semver license](packages/install-guard/SEMVER-LICENSE.txt)
