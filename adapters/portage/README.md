# AIddit check for Portage

A check for [Portage](https://github.com/tomtom87/Portage) (`portage-cli` 0.18.0 or newer). Before a purchase completes, and on dry runs, it looks up the store's address: is it on a public scam or phishing report list, and was it registered less than 90 days ago? For Korean stores it compares the seller number on the page with the government filing instead of the registration date.

One Ruby file, no gems, no key, no account. We, the AIddit team, make both this check and the service it asks.

## Set up

```sh
curl -fsSL https://raw.githubusercontent.com/code-whiterabbit/aiddit-oss/302122020a76b159c03a78cf4a99724208e3ae9f/adapters/portage/aiddit-check.rb -o ~/.portage/aiddit-check.rb
```

The URL is pinned to the commit Portage tested and links to for [v0.28.0](https://github.com/tomtom87/Portage/blob/v0.28.0/docs/api/cli-json.md#community-checks), so you run the exact file you read instead of whatever is on `main` today. When a new version is tested, the pin moves to its commit.

Read the file, then add it to `~/.portage/config.json`. Use the full path, because `~` is not expanded there.

```json
{
  "checks": {
    "aiddit": { "command": ["ruby", "/Users/you/.portage/aiddit-check.rb"], "approved": true }
  }
}
```

Try it without buying anything:

```sh
echo '{"request":{"merchant":"allbirds.com"}}' | ruby ~/.portage/aiddit-check.rb; echo "exit $?"
```

## What it answers

Portage drops the text of a check that passes. So this one passes only on a clear answer, and holds with the reason on everything else, including its own failures. A hold is not a claim of fraud: Portage hands the checkout to you, and you decide.

| What the lookup found | Answer |
| --- | --- |
| Not on the lists, registered 90 days ago or more | Pass |
| Korean store or marketplace seller with an open filing that fits | Pass, also when it is on a report list, because those lists hold old entries |
| Any other store on a report list | Hold |
| Registered less than 90 days ago | Hold |
| The registration date lookup failed | Hold, "looking up its registration date failed" |
| No registration date can be had for this address (`.io`, `.de` and some others, or an address many stores share) | Hold. `--allow-no-date` lets these pass |
| Korean store with a different seller number, only closed filings, or no working page | Hold |
| Korean store the filing could not confirm | Hold |
| The service or the report lists did not answer | Hold, with what failed |

The one setting goes in the command: `["ruby", "/Users/you/.portage/aiddit-check.rb", "--allow-no-date"]`. It never lets a failed lookup pass.

## What is sent

Only the store's host name and the name `portage-check`, to `aiddit-shop.prompt-battle.workers.dev`. Products, amounts, your search and the stage (dry run or purchase) stay on your computer.

The service asks aiddit.pro about the report lists and the domain registry about the date. For a Korean store it opens the store's front page. Store addresses looked up this way are not stored, only a daily count per caller name and result. It sees your IP address to limit requests and does not write it to its database. The server code is not public. [Sources, limits and stored data](https://aiddit-shop.prompt-battle.workers.dev/privacy/en)

## Limits

- Passing does not mean a store is safe. Lists miss new scams, and an old address can be bought.
- It takes about a second, up to 20. 60 lookups a minute.
- With `"command": ["env", "AIDDIT_PROBE=1", "ruby", ...]` a lookup is left out of our counts. Use it for tests.

Run the tests with `ruby test.rb` (Ruby 3.2 or newer).

[MIT](../../LICENSE)
