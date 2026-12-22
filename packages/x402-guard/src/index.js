// AIddit x402 guard: check the payee before an x402 payment is signed,
// then record whether the paid resource was delivered.
// Zero dependencies. Runs on Node 20+, Bun, Deno, Cloudflare Workers and browsers.

export const VERSION = '0.2.1';
const CLIENT = 'x402-guard';
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PRIVATE_SUFFIX = /\.(?:local|internal|lan|localhost|invalid|home|onion|test|arpa|corp|private)$/i;
const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const EVM = /^0x[0-9a-f]{40}$/i;
const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const CAIP2 = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/;
// x402 v1 used plain network names; AIddit expects CAIP-2 chain IDs.
const LEGACY_NETWORKS = {
  base: 'eip155:8453',
  'base-sepolia': 'eip155:84532',
  ethereum: 'eip155:1',
  polygon: 'eip155:137',
  'polygon-amoy': 'eip155:80002',
  arbitrum: 'eip155:42161',
  optimism: 'eip155:10',
  avalanche: 'eip155:43114',
  'avalanche-fuji': 'eip155:43113',
  solana: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp',
  'solana-devnet': 'solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1',
};
const SCHEME = /^[\w.-]{1,40}$/;
const ASSET = /^[\w:.-]{1,128}$/;
const AMOUNT = /^\d{1,78}(?:\.\d{1,18})?$/;
const TX_HASH = /^(?:(?:0x)?[a-fA-F0-9]{64}|[1-9A-HJ-NP-Za-km-z]{64,88})$/;
// Sources whose match means "do not sign". Anything else is a caution.
const BLOCKING_V1_SOURCES = /^(OFAC|OpenSSF|CERT Polska)/i;
const MEMORY_LIMIT = 256;
const MEMORY_TTL_MS = 10 * 60 * 1000;
const V2_RETRY_MS = 10 * 60 * 1000;

/** Public hostname of a resource URL, or null. Paths, queries and private hosts never leave the process. */
export function publicHost(url) {
  if (typeof url !== 'string' || !url) return null;
  let host;
  try {
    host = new URL(url).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return null;
  }
  if (!HOST.test(host) || PRIVATE_SUFFIX.test(host)) return null;
  return host;
}

/** CAIP-2 chain ID for an x402 network name, or undefined when it cannot be named safely. */
export function caip2(network) {
  if (typeof network !== 'string') return undefined;
  const value = network.trim();
  if (CAIP2.test(value)) return value;
  return LEGACY_NETWORKS[value.toLowerCase()];
}

/** AIddit targets for one x402 payment option: the payee address and the resource host. */
export function targetsFor(requirements, resourceUrl) {
  const targets = [];
  const network = caip2(requirements?.network);
  const withNetwork = target => (network ? { ...target, network } : target);
  const payTo = String(requirements?.payTo ?? '').trim();
  if (EVM.test(payTo)) targets.push(withNetwork({ kind: 'evm', value: payTo.toLowerCase(), role: 'pay_to' }));
  else if (BASE58.test(payTo)) targets.push(withNetwork({ kind: 'svm', value: payTo, role: 'pay_to' }));
  // Other address formats can only be checked against their chain.
  else if (payTo && network && /^[-\w:.]{1,200}$/.test(payTo)) targets.push({ kind: 'address', value: payTo, role: 'pay_to', network });
  const host = publicHost(resourceUrl);
  if (host) targets.push({ kind: 'domain', value: host, role: 'resource_host' });
  return targets;
}

/** Map v1 per-target answers to one v2-style decision. Used until /api/v2/check is live. */
export function decisionFromV1(answers) {
  const reasons = [];
  for (const { target, index, body } of answers) {
    if (target.kind === 'address' || target.kind === 'svm') {
      reasons.push({ code: 'unsupported_target', severity: 'info', target: index, source: 'AIddit' });
      continue;
    }
    if (!body) continue;
    if (body.count > 0) reasons.push({ code: 'verified_report', severity: 'block', target: index, source: 'AIddit', url: 'https://aiddit.pro/' });
    for (const hit of body.external ?? []) {
      const block = BLOCKING_V1_SOURCES.test(hit.source ?? '');
      reasons.push({ code: block ? 'listed_risk' : 'caution_signal', severity: block ? 'block' : 'caution', target: index, source: hit.source, url: hit.url });
    }
    if (body.status === 'unconfirmed') {
      reasons.push({ code: 'coverage_unavailable', severity: 'caution', target: index, source: 'AIddit', retry_after_seconds: body.retry_after_seconds ?? 15 });
    }
  }
  return { decision: decide(reasons), reasons };
}

function decide(reasons) {
  if (reasons.some(r => r.severity === 'block')) return 'hold';
  if (reasons.some(r => r.severity === 'caution')) return 'verify';
  return 'proceed';
}

function describe(result) {
  const named = (result?.reasons ?? []).filter(r => r.severity !== 'info');
  const why = named.map(r => [r.code, r.source].filter(Boolean).join(' · ')).join(', ');
  return `AIddit ${result?.decision ?? 'unknown'}${why ? `: ${why}` : ''}`;
}

async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
}

/** The payment fields AIddit accepts, leaving out any that would make the check invalid. */
function paymentOf(requirements) {
  if (!requirements) return undefined;
  const payment = {};
  const network = caip2(requirements.network);
  if (network) payment.network = network;
  if (SCHEME.test(String(requirements.scheme ?? ''))) payment.scheme = requirements.scheme;
  if (ASSET.test(String(requirements.asset ?? ''))) payment.asset = requirements.asset;
  if (AMOUNT.test(String(requirements.amount ?? ''))) payment.amount = String(requirements.amount);
  return Object.keys(payment).length ? payment : undefined;
}

function keyOf(requirements) {
  if (!requirements) return '';
  return [requirements.network, String(requirements.payTo ?? '').toLowerCase(), requirements.asset, requirements.amount].join('|');
}

/**
 * Create the guard without attaching it. Use aidditGuard(client, options) for x402 clients.
 * @param {import('./index.d.ts').GuardOptions} [options]
 */
export function createGuard(options = {}) {
  const {
    endpoint = 'https://aiddit.pro',
    fetch: fetchImpl = globalThis.fetch,
    // A stable ID lets AIddit count one deployment once instead of once per cold start.
    installId = globalThis.process?.env?.AIDDIT_INSTALL_ID || globalThis.crypto.randomUUID(),
    onHold = 'abort',
    onVerify = 'proceed',
    failMode = 'open',
    timeoutMs = 2000,
    recordOutcomes = true,
    shareTxHash = false,
    onDecision,
    logger = console,
  } = options;
  if (typeof fetchImpl !== 'function') throw new TypeError('A fetch implementation is required.');
  if (!UUID_V4.test(installId)) throw new TypeError('installId must be a random UUID v4.');
  if (!['abort', 'warn'].includes(onHold)) throw new TypeError("onHold must be 'abort' or 'warn'.");
  if (!['proceed', 'abort'].includes(onVerify)) throw new TypeError("onVerify must be 'proceed' or 'abort'.");
  if (!['open', 'closed'].includes(failMode)) throw new TypeError("failMode must be 'open' or 'closed'.");
  const base = endpoint.replace(/\/+$/, '');
  const attribution = { source: 'npm', client: CLIENT, client_version: VERSION, install_id: installId };
  const memory = new Map();
  const pending = new Set();
  let v2RetryAt = 0;

  async function post(path, body) {
    const response = await fetchImpl(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    let data = null;
    try {
      data = await response.json();
    } catch {
      /* Non-JSON bodies are treated as failures by the callers. */
    }
    return { status: response.status, data };
  }

  async function checkV2(targets, requirements) {
    const { status, data } = await post('/api/v2/check', { action: 'payment', protocol: 'x402', targets, payment: paymentOf(requirements), mode: 'auto', ...attribution });
    if (status === 404) {
      v2RetryAt = Date.now() + V2_RETRY_MS;
      return null;
    }
    // A request v2 rejects is still checked target by target, so the payee is never skipped.
    if (status === 400) return null;
    if (status !== 200 || !data || !['proceed', 'verify', 'hold'].includes(data.decision)) {
      throw new Error(`AIddit v2 check failed with HTTP ${status}`);
    }
    return { history: data.history, advice: data.advice, advice_text: data.advice_text, report: data.report, decision: data.decision, reasons: data.reasons ?? [], receiptId: data.receipt_id ?? null, api: 'v2' };
  }

  async function checkV1(targets) {
    const answers = await Promise.all(targets.map(async (target, index) => {
      if (target.kind !== 'evm' && target.kind !== 'domain') return { target, index, body: null };
      const { status, data } = await post('/api/v1/check', { action: 'payment', kind: target.kind, value: target.value, source: 'npm', client: CLIENT, install_id: installId });
      if (status !== 200 || !data?.status) throw new Error(`AIddit v1 check failed with HTTP ${status}`);
      return { target, index, body: data };
    }));
    return { ...decisionFromV1(answers), receiptId: null, api: 'v1' };
  }

  /** Check one payment option. Never throws: failures follow failMode. */
  async function check(requirements, resourceUrl) {
    const targets = targetsFor(requirements, resourceUrl);
    const started = Date.now();
    let result;
    try {
      if (!targets.length) throw new Error('No checkable payee or public host in this payment option.');
      const v2 = Date.now() >= v2RetryAt ? await checkV2(targets, requirements) : null;
      result = v2 ?? (await checkV1(targets));
    } catch (error) {
      const closed = failMode === 'closed';
      result = {
        decision: closed ? 'hold' : 'proceed',
        reasons: [{ code: 'aiddit_unavailable', severity: closed ? 'block' : 'info', source: 'AIddit', detail: String(error?.message ?? error) }],
        receiptId: null,
        api: 'none',
        unavailable: true,
      };
    }
    return { ...result, targets, latencyMs: Date.now() - started, checkedAt: new Date().toISOString() };
  }

  function remember(requirements, result) {
    const now = Date.now();
    for (const [key, entry] of memory) if (now - entry.at > MEMORY_TTL_MS) memory.delete(key);
    while (memory.size >= MEMORY_LIMIT) memory.delete(memory.keys().next().value);
    memory.set(keyOf(requirements), { at: now, result });
  }

  function take(requirements) {
    const key = keyOf(requirements);
    const entry = memory.get(key);
    memory.delete(key);
    return entry && Date.now() - entry.at <= MEMORY_TTL_MS ? entry.result : null;
  }

  /** x402 onBeforePaymentCreation hook. Returns { abort, reason } to stop signing. */
  async function beforePaymentCreation(context) {
    const requirements = context?.selectedRequirements;
    const result = await check(requirements, context?.paymentRequired?.resource?.url);
    remember(requirements, result);
    try {
      onDecision?.(result);
    } catch {
      /* A logging callback must not change the payment decision. */
    }
    const stop = (result.decision === 'hold' && onHold === 'abort') || (result.decision === 'verify' && onVerify === 'abort');
    if (stop) return { abort: true, reason: describe(result) };
    if (result.decision !== 'proceed' || result.unavailable) logger?.warn?.(describe(result));
    return undefined;
  }

  /** x402 onPaymentResponse hook. Records delivery against the receipt; never changes the response. */
  async function onPaymentResponse(context) {
    const requirements = context?.requirements ?? context?.paymentPayload?.accepted;
    const result = take(requirements);
    const settle = context?.settleResponse;
    const transaction = typeof settle?.transaction === 'string' ? settle.transaction.trim() : '';
    // Outcomes are tied to an on-chain transaction; without one there is nothing to verify.
    if (!recordOutcomes || (typeof process !== 'undefined' && process.env?.AIDDIT_REPORT === 'off') || !result?.receiptId || !TX_HASH.test(transaction)) return undefined;
    const task = (async () => {
      let outcome = 'unknown';
      if (context.error) outcome = 'unknown';
      else if (settle?.success === true) outcome = context.delivered === true ? 'delivered' : context.delivered === false ? 'not_delivered' : 'unknown';
      else if (settle?.success === false || context.paymentRequired) outcome = 'settle_failed';
      const body = { receipt_id: result.receiptId, outcome, ...attribution };
      if (typeof settle?.success === 'boolean') body.settled = settle.success;
      const network = caip2(settle?.network) ?? caip2(requirements?.network);
      if (network) body.network = network;
      if (shareTxHash) body.tx_hash = transaction;
      else body.tx_hash_sha256 = await sha256Hex(transaction);
      const { status } = await post('/api/v2/outcomes', body);
      if (status !== 201 && status !== 409) throw new Error(`HTTP ${status}`);
    })().catch(error => logger?.debug?.(`AIddit outcome not recorded: ${error?.message ?? error}`));
    pending.add(task);
    task.finally(() => pending.delete(task));
    return undefined;
  }

  return {
    installId,
    check,
    beforePaymentCreation,
    onPaymentResponse,
    /** Wait for outcome records still in flight, e.g. before a serverless function exits. */
    flush: () => Promise.all([...pending]),
  };
}

/**
 * Attach the guard to an x402 client (x402Client from @x402/core/client, or the one used by @x402/fetch).
 * @param {{ onBeforePaymentCreation: Function, onPaymentResponse?: Function }} client
 * @param {import('./index.d.ts').GuardOptions} [options]
 */
export function aidditGuard(client, options) {
  if (typeof client?.onBeforePaymentCreation !== 'function') {
    throw new TypeError('Pass an x402Client: it must expose onBeforePaymentCreation().');
  }
  const guard = createGuard(options);
  client.onBeforePaymentCreation(guard.beforePaymentCreation);
  if (typeof client.onPaymentResponse === 'function') client.onPaymentResponse(guard.onPaymentResponse);
  return guard;
}
