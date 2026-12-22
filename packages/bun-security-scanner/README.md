# @aiddit/bun-security-scanner

Check resolved npm versions during Bun installs, including transitive dependencies. No API key or runtime dependencies. Tested with Bun 1.5.0.

```sh
bun add --dev @aiddit/bun-security-scanner@0.1.1
```

Add this section to `bunfig.toml` (merge it if present), then run `bun install`.

```toml
[install.security]
scanner = "@aiddit/bun-security-scanner"
```

The scanner exports the [Bun version 1 scanner interface](https://bun.com/docs/pm/security-scanner-api). It checks the packages Bun supplies. A full install scans the project. Incremental commands can supply fewer packages. Bun can fetch and cache archives before scanning. A fatal result stops installation.

| AIddit result | Bun behavior |
| --- | --- |
| hold | fatal advisory, install aborted |
| verify | warn advisory, interactive prompt or nonzero exit in CI |
| proceed | no advisory, no guarantee of safety |
| Timeout, rate limit, invalid response or outage | one diagnostic with the unchecked count, no advisory for missing results |

**Disclosure.** Only exact name@version pairs whose tarball matches the canonical HTTPS registry.npmjs.org path are sent to https://aiddit.pro/api/v2/bulk with client bun-security-scanner. The service sees the outgoing IP. No paths, project name, credentials, requested ranges or tarball URLs are included. Private registries, signed URLs, local packages, Git sources and unknown tarball formats are skipped. A private package hosted on npm's public registry with an identical canonical URL cannot be distinguished by the Bun API. Do not enable this scanner if that applies to you.

Up to 100 unique pairs per request, two concurrent requests, ten seconds per request. A 429 stops new batches. The service allows 30 requests per IP per hour. Set AIDDIT_PROBE=1 for internal tests. Run `bun test` in the source checkout. Integration tests use only harmless public dependencies with lifecycle scripts disabled and simulate the service response locally.

MIT
