# Check a package without a global install

```sh
npx -y @aiddit/install-guard@0.4.1 -- npm i lodash@4.17.21
```

```text
lodash@4.17.21 proceed
postmark-mcp@1.0.16 hold malicious_package
exit codes    proceed 0    hold 2    verify 3
```

Node 18+ runs only the checker. It never installs the target. For payments, see [x402 Guard](https://www.npmjs.com/package/@aiddit/x402-guard).

```sh
npx -y @aiddit/install-guard@0.4.1 -- npm i postmark-mcp@1.0.16
```

## Optional global install and hooks

```sh
npm install -g @aiddit/install-guard@0.4.1
aiddit-install-check -- pip install 'requests==2.32.3'
```

## Agent setup

Run `aiddit-install-check setup codex --print` to preview. Replace codex with claude-code, cursor, gemini, opencode or pi. Without a flag the CLI asks y/N and prints the apply command on confirmation. Only --yes writes. Review settings before applying. Restart the agent and trust the hook in Codex /hooks. Avoid installing two copies. JSON hooks use the installed CLI on PATH. Pi and OpenCode load a local copy.

The CLI sends source npm by default and hooks identify their agent. AIDDIT_PROBE=1 marks checks and bypasses cached reads and writes.

## Claude Code

Add this to .claude/settings.json with the executable on PATH. The Bash PreToolUse hook reads tool_input.command from stdin. It exits 0 with JSON. On proceed it leaves normal permissions intact. On verify it asks for approval. On hold it denies the command and shows the reason.

```json
{
  "hooks": {
    "PreToolUse": [{
      "matcher": "Bash",
      "hooks": [{"type": "command", "command": "aiddit-install-check --claude"}]
    }]
  }
}
```

Hook reference https://code.claude.com/docs/en/hooks

## AGENTS.md for Codex and Cursor

```text
Before a public package install, run aiddit-install-check -- followed by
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
| Public npm or PyPI | Unpinned package name | Command, path, working directory, environment |
| AIddit v2/check | Ecosystem, name, exact version, install action, package role, auto mode, client aiddit-install-guard and optional random UUID | Command, paths, shell variables, credentials, source files |

Use only with public packages. Registry configuration is ignored. Set AIDDIT_INSTALL_ID to a random UUID v4 to opt in. AIddit stores targets and installation IDs as HMACs. Receipt access expires after 90 days. See [Privacy](https://aiddit.pro/privacy).

Up to five targets per request. Decisions are cached for 24 hours in ~/.aiddit/install-cache under hashed keys. Registry metadata may be refreshed before a cache hit. Each request times out after three seconds. Errors warn and pass by default. Set AIDDIT_FAIL=closed to block on errors. Unsupported syntax is still unchecked. Includes node-semver 6.3.1 under the ISC license in SEMVER-LICENSE.txt.

## Public links

Install the `@aiddit/install-guard` with Node 18 or newer. Preview with `aiddit-install-check setup codex --print`. Use the same environment and replace --print with --yes to apply. Supported URL tools send only public DNS names. A hold blocks, verify warns, and errors pass after a three-second timeout. Results are cached for 24 hours. Set AIDDIT_LINKS=off to disable. Codex hosted WebSearch is outside local hooks. Pi requires a URL tool extension.
