# Add a payee check to your x402 client in five lines

```sh
npm install @aiddit/x402-guard@0.2.1
```

```js
import { aidditGuard } from '@aiddit/x402-guard'
aidditGuard(client, {
  onVerify: 'abort',
  failMode: 'closed'
})
```

Use your configured client. This example also stops on verify and lookup errors. For package checks, see [Install Guard](https://www.npmjs.com/package/@aiddit/install-guard).

## What happens on each payment

1. **Before signing** (`onBeforePaymentCreation`): the selected option's `payTo` address and the resource **hostname** are checked against AIddit: OFAC SDN crypto addresses, CERT Polska and PhishTank phishing hosts, and AIddit-reviewed incident reports.
2. **Decision**:
   - `hold`: the payee or host is on a blocking list. **Signing is aborted** (x402 throws `Payment creation aborted: AIddit hold: …`).
   - `verify`: a weaker signal, such as a historical phishing host. The payment continues and a warning is logged. Set `onVerify: 'abort'` to stop.
   - `proceed`: no known issue in AIddit coverage. This is not a safety guarantee; keep your spend limits.
3. **After the response** (`onPaymentResponse`): when AIddit issued a receipt and the payment has a transaction, the guard records `delivered`, `not_delivered` (settled but no resource) or `settle_failed`. Facilitators see settlement, not delivery; these outcomes fill that gap.

## Options

```js
aidditGuard(client, {
  installId: '…',         // random UUID v4; defaults to AIDDIT_INSTALL_ID, else one per process
  onHold: 'abort',        // or 'warn'
  onVerify: 'proceed',    // or 'abort'
  failMode: 'open',       // AIddit unreachable: 'open' warns and continues, 'closed' aborts
  timeoutMs: 2000,
  recordOutcomes: true,
  shareTxHash: false,     // by default only the SHA-256 of the transaction hash is sent
  onDecision: (result) => log(result), // keep result.receiptId as your audit trail
});
```

Set `AIDDIT_INSTALL_ID` to one UUID (`node -e "console.log(crypto.randomUUID())"`) per deployment so serverless cold starts count as one installation.

`createGuard(options)` returns the same hooks without attaching them. `guard.check(requirements, resourceUrl)` runs a check by hand. In serverless functions, `await guard.flush()` before returning so outcome records finish.

## What is sent, and what is not

| Sent | Never sent |
|---|---|
| `payTo`, network, asset, amount of the selected option | URL paths, query strings, request or response bodies |
| Resource **hostname** (public hosts only) | Private hosts (`.local`, `.internal`, IP addresses) |
| `client: "x402-guard"`, version, your `installId` | Your wallet address, keys, prompts |
| Outcome and SHA-256 of the transaction hash | Raw transaction hash, unless `shareTxHash: true` |

## Status

`0.2.1` is an early release. Each check uses AIddit's v2 decision API and returns a `receiptId`; if v2 rejects a request, the payee and host are still checked one by one through v1. Legacy x402 network names such as `base` are sent as CAIP-2 chain IDs. Outcomes are recorded only for payments with an on-chain transaction. Questions and integration help: https://aiddit.pro/

MIT License.

Set `AIDDIT_REPORT=off` or `recordOutcomes: false` to disable automatic reporting. Results include `history` and optional `advice`. `start_small` does not block a payment. A raw transaction hash can reveal the sender address through public RPC records.
