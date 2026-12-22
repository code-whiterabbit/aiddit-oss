# Stop your coding agent from installing known malware

```sh
npx -y @aiddit/install-guard@0.5.0 setup claude-code
```

It shows the exact settings change and asks before writing. After a restart, Claude Code checks each npm or PyPI package it is about to install against live OSV malware records and AIddit. A version with a malware record is denied and the agent sees why.

```text
postmark-mcp@1.0.16 hold malicious_package
https://aiddit.pro/c/npm:postmark-mcp@1.0.16
```

Use `codex`, `cursor`, `gemini`, `opencode` or `pi` in place of `claude-code`. Codex also needs you to trust the hook in `/hooks`. Undo with the same command plus `--remove`. Free, no account, MIT.

## Try it without changing any settings

```sh
npx -y @aiddit/install-guard@0.5.0 -- npm i postmark-mcp@1.0.16
```

Node 18+ runs only the checker. It never installs the target. Exit codes are proceed 0, hold 2, verify 3. For payments, see [x402 Guard](https://www.npmjs.com/package/@aiddit/x402-guard).

## What setup writes

- A copy of the checker in `~/.aiddit`, and a hook entry in your agent's settings. Other settings are kept. An entry from an older version is replaced.
- A random install ID in `~/.aiddit/install-id`. It is sent with automatic checks so we can count active installs, and stored only as a keyed hash. Add `--no-id` to leave it out.

`--print` previews without writing. `--yes` skips the question.

On proceed the hook leaves your normal permissions intact. On verify it asks for approval. On hold it denies the command and shows the reason. Hook reference https://code.claude.com/docs/en/hooks

## AGENTS.md for Codex and Cursor

```text
Before a public package install, run npx -y @aiddit/install-guard@0.5.0 -- followed by
the original package manager and arguments. Never include private packages.
On 0 inspect warnings and follow normal permissions. On 2 stop and report
the reason. On 3 pause and ask the user to verify before installing.
```

OpenClaw Guard 1.1.0 can check exec commands when checkInstalls is enabled. Both verify and hold stop execution for review.

## Coverage

`npm install`, `npm i`, `npm add`, `pnpm add`, `yarn add`, `bun add`, `pip install`, `pip3 install`, `uv add`, `uv pip install`, `poetry add`, `pipx install`

Exact pins go directly to AIddit. npm resolves tags and the highest version matching a range. PyPI uses info.version for unpinned packages. Constraints can change the installed version, so constrained PyPI requests also prompt for review. A missing registry entry triggers verify. Flags, paths, git, file and URL specifications are marked unchecked. Lockfile-only installs such as npm ci, transitive dependencies and complex shell expansions are outside coverage. Use direct commands and quote ranges. A clean result cannot guarantee safety.

## Data and failures

| Destination | Sent | Excluded |
|---|---|---|
| [OSV](https://osv.dev) | Ecosystem, name, exact version | Everything else. AIDDIT_OSV=off turns it off |
| Public npm or PyPI | Unpinned package name | Command, path, working directory, environment |
| AIddit v2/check | Ecosystem, name, exact version, install action, package role, auto mode, client aiddit-install-guard and optional random UUID | Command, paths, shell variables, credentials, source files |

Use only with public packages. Registry configuration is ignored. Agent setup adds a random install ID unless you pass --no-id. One-off checks send none unless you set AIDDIT_INSTALL_ID. AIddit stores targets and installation IDs as HMACs. Receipt access expires after 90 days. See [Privacy](https://aiddit.pro/privacy).

Up to five targets per request. Decisions are cached for 24 hours in ~/.aiddit/install-cache under hashed keys. Registry metadata may be refreshed before a cache hit. Each request times out after three seconds. Errors warn and pass by default. Set AIDDIT_FAIL=closed to block on errors. Unsupported syntax is still unchecked. Includes node-semver 6.3.1 under the ISC license in SEMVER-LICENSE.txt.

## Public links

Supported URL tools send only public DNS names. A hold blocks, verify warns, and errors pass after a three-second timeout. Results are cached for 24 hours. Set AIDDIT_LINKS=off to disable. Codex hosted WebSearch is outside local hooks. Pi requires a URL tool extension.
