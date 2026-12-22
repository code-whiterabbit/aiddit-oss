import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { aidditGuard, caip2, createGuard, decisionFromV1, publicHost, targetsFor } from '../src/index.js';

const INSTALL = '6f1c1f3e-8d0e-4a51-9a63-2b1f8f5d2c11';
const PAY_TO = '0xAbCdEf0123456789aBcDeF0123456789AbCdEf01';
const requirements = { scheme: 'exact', network: 'eip155:8453', asset: '0x833589fcd6edb6e08f4c7c32d4f71b54bda02913', amount: '10000', payTo: PAY_TO, maxTimeoutSeconds: 60, extra: {} };
const context = { paymentRequired: { x402Version: 2, resource: { url: 'https://api.seller.example/v1/search?q=secret' }, accepts: [requirements] }, selectedRequirements: requirements };
const quiet = { warn() {}, debug() {} };

/** Fake AIddit server. routes: path -> (body) => [status, json]. Records every call. */
function server(routes) {
  const calls = [];
  const fetch = async (url, init) => {
    const path = new URL(url).pathname;
    const body = JSON.parse(init.body);
    calls.push({ path, body });
    const route = routes[path];
    if (!route) return new Response('{}', { status: 404 });
    const [status, json] = route(body);
    return new Response(JSON.stringify(json), { status, headers: { 'Content-Type': 'application/json' } });
  };
  return { fetch, calls };
}

/** Minimal stand-in that follows x402Client's hook contract: a before-hook abort throws before signing. */
function x402ClientLike() {
  const before = [], after = [];
  return {
    onBeforePaymentCreation(h) { before.push(h); return this; },
    onPaymentResponse(h) { after.push(h); return this; },
    async createPaymentPayload(ctx) {
      for (const h of before) {
        const r = await h(ctx);
        if (r && r.abort) throw new Error(`Payment creation aborted: ${r.reason}`);
      }
      return { x402Version: 2, accepted: ctx.selectedRequirements, payload: {} };
    },
    async respond(ctx) { for (const h of after) await h(ctx); },
  };
}

test('targets carry the payee and the public host only, never paths or private hosts', () => {
  assert.deepEqual(targetsFor(requirements, context.paymentRequired.resource.url), [
    { kind: 'evm', value: PAY_TO.toLowerCase(), role: 'pay_to', network: 'eip155:8453' },
    { kind: 'domain', value: 'api.seller.example', role: 'resource_host' },
  ]);
  assert.equal(publicHost('http://printer.local/pay'), null);
  assert.equal(publicHost('http://127.0.0.1:8080/x'), null);
  assert.equal(publicHost('not a url'), null);
  assert.equal(targetsFor({ ...requirements, network: 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp', payTo: '9xQeWvG816bUx9EPjHmaT23yvVM2ZWbrrpZb9PusVFin' })[0].kind, 'svm');
  assert.equal(targetsFor({ ...requirements, network: 'tvm:-239', payTo: 'EQD-example-address' })[0].kind, 'address');
});

test('networks are sent as CAIP-2 chain IDs and left out when they cannot be named', () => {
  assert.equal(caip2('base'), 'eip155:8453');
  assert.equal(caip2('eip155:8453'), 'eip155:8453');
  assert.equal(caip2('solana'), 'solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp');
  assert.equal(caip2(''), undefined);
  assert.equal(caip2('Some Chain'), undefined);
  assert.equal(targetsFor({ ...requirements, network: 'base' })[0].network, 'eip155:8453');
  assert.equal('network' in targetsFor({ ...requirements, network: '' })[0], false);
  assert.deepEqual(targetsFor({ ...requirements, network: '', payTo: 'EQD-example-address' }), []);
});

test('a request v2 rejects is checked through v1 instead of failing open', async () => {
  const api = server({
    '/api/v2/check': () => [400, { error: 'Provide a public address and CAIP-2 network.' }],
    '/api/v1/check': body => [200, body.kind === 'evm' ? { status: 'review', count: 0, external: [{ source: 'OFAC SDN · EVM', url: 'https://ofac.example/' }] } : { status: 'no_match', count: 0, external: [] }],
  });
  const guard = createGuard({ fetch: api.fetch, installId: INSTALL, logger: quiet });
  const result = await guard.check({ ...requirements, network: 'base', asset: 'not an asset!', amount: '1e5' }, context.paymentRequired.resource.url);
  assert.equal(result.decision, 'hold');
  assert.equal(result.api, 'v1');
  const v2 = api.calls[0].body;
  assert.deepEqual(v2.payment, { network: 'eip155:8453', scheme: 'exact' });
  await guard.check(requirements);
  assert.equal(api.calls.filter(c => c.path === '/api/v2/check').length, 2, 'a 400 is not remembered as a missing v2');
});

test('v2 hold stops signing with a readable reason and sends attribution for the evidence ladder', async () => {
  const api = server({ '/api/v2/check': () => [200, { decision: 'hold', reasons: [{ code: 'sanctions_match', severity: 'block', target: 0, source: 'OFAC SDN' }], receipt_id: 'rcpt_01JFW7Q8M3V2A9K4T6R5Y0BNCD' }] });
  const seen = [];
  const client = x402ClientLike();
  aidditGuard(client, { fetch: api.fetch, installId: INSTALL, onDecision: r => seen.push(r), logger: quiet });
  await assert.rejects(client.createPaymentPayload(context), /Payment creation aborted: AIddit hold: sanctions_match · OFAC SDN/);
  assert.equal(seen[0].decision, 'hold');
  const { body } = api.calls[0];
  assert.equal(body.mode, 'auto');
  assert.equal(body.client, 'x402-guard');
  assert.equal(body.install_id, INSTALL);
  assert.equal(JSON.stringify(body).includes('secret'), false);
  assert.equal(JSON.stringify(body).includes('/v1/search'), false);
});

test('verify proceeds by default and can be configured to stop', async () => {
  const verify = () => [200, { decision: 'verify', reasons: [{ code: 'historical_phishing_host', severity: 'caution', target: 1, source: 'PhishTank' }], receipt_id: 'rcpt_01JFW7Q8M3V2A9K4T6R5Y0BNCE' }];
  const warnings = [];
  const lenient = createGuard({ fetch: server({ '/api/v2/check': verify }).fetch, installId: INSTALL, logger: { warn: m => warnings.push(m) } });
  assert.equal(await lenient.beforePaymentCreation(context), undefined);
  assert.match(warnings[0], /AIddit verify: historical_phishing_host · PhishTank/);
  const strict = createGuard({ fetch: server({ '/api/v2/check': verify }).fetch, installId: INSTALL, onVerify: 'abort', logger: quiet });
  assert.equal((await strict.beforePaymentCreation(context)).abort, true);
});

test('until v2 is live, v1 answers are combined into one decision', async () => {
  const cases = [
    [{ status: 'review', count: 0, external: [{ source: 'OFAC SDN', url: 'https://ofac.example/' }] }, 'hold'],
    [{ status: 'review', count: 0, external: [{ source: 'PhishTank', url: 'https://phishtank.example/' }] }, 'verify'],
    [{ status: 'unconfirmed', count: 0, external: [] }, 'verify'],
    [{ status: 'no_match', count: 0, external: [] }, 'proceed'],
    [{ status: 'review', count: 1, external: [] }, 'hold'],
  ];
  for (const [answer, expected] of cases) {
    const api = server({ '/api/v1/check': body => [200, body.kind === 'evm' ? answer : { status: 'no_match', count: 0, external: [] }] });
    const guard = createGuard({ fetch: api.fetch, installId: INSTALL, logger: quiet });
    const result = await guard.check(requirements, context.paymentRequired.resource.url);
    assert.equal(result.decision, expected, JSON.stringify(answer));
    assert.equal(result.api, 'v1');
    assert.deepEqual(api.calls.map(c => c.path), ['/api/v2/check', '/api/v1/check', '/api/v1/check']);
    assert.deepEqual(api.calls.slice(1).map(c => [c.body.kind, c.body.client, c.body.install_id]), [['evm', 'x402-guard', INSTALL], ['domain', 'x402-guard', INSTALL]]);
  }
  assert.equal(decisionFromV1([{ target: { kind: 'svm' }, index: 0, body: null }]).decision, 'proceed');
});

test('a missing v2 is remembered so later payments go straight to v1', async () => {
  const api = server({ '/api/v1/check': () => [200, { status: 'no_match', count: 0, external: [] }] });
  const guard = createGuard({ fetch: api.fetch, installId: INSTALL, logger: quiet });
  await guard.check(requirements, context.paymentRequired.resource.url);
  await guard.check(requirements, context.paymentRequired.resource.url);
  assert.equal(api.calls.filter(c => c.path === '/api/v2/check').length, 1);
});

test('outages fail open by default and closed on request', async () => {
  const down = async () => { throw new Error('connect ECONNREFUSED'); };
  const open = createGuard({ fetch: down, installId: INSTALL, logger: quiet });
  assert.equal(await open.beforePaymentCreation(context), undefined);
  const closed = createGuard({ fetch: down, installId: INSTALL, failMode: 'closed', logger: quiet });
  const stop = await closed.beforePaymentCreation(context);
  assert.equal(stop.abort, true);
  assert.match(stop.reason, /aiddit_unavailable/);
  const bad = server({ '/api/v2/check': () => [500, { error: 'boom' }] });
  assert.equal((await createGuard({ fetch: bad.fetch, installId: INSTALL, failMode: 'closed', logger: quiet }).check(requirements)).decision, 'hold');
});

test('delivery outcomes are tied to the receipt and carry a hashed transaction by default', async () => {
  const tx = '0x' + 'ab'.repeat(32);
  const settled = { success: true, transaction: tx, network: 'eip155:8453' };
  for (const [shareTxHash, delivered, outcome] of [[false, false, 'not_delivered'], [true, true, 'delivered']]) {
    const api = server({
      '/api/v2/check': () => [200, { decision: 'proceed', reasons: [], receipt_id: 'rcpt_01JFW7Q8M3V2A9K4T6R5Y0BNCF' }],
      '/api/v2/outcomes': () => [201, { id: 'out_1', status: 'recorded' }],
    });
    const client = x402ClientLike();
    const guard = aidditGuard(client, { fetch: api.fetch, installId: INSTALL, shareTxHash, logger: quiet });
    const payload = await client.createPaymentPayload(context);
    await client.respond({ paymentPayload: payload, requirements, delivered, settleResponse: settled });
    await guard.flush();
    const record = api.calls.find(c => c.path === '/api/v2/outcomes').body;
    assert.equal(record.receipt_id, 'rcpt_01JFW7Q8M3V2A9K4T6R5Y0BNCF');
    assert.equal(record.outcome, outcome);
    assert.equal(record.settled, true);
    if (shareTxHash) assert.equal(record.tx_hash, tx);
    else {
      assert.equal(record.tx_hash, undefined);
      assert.equal(record.tx_hash_sha256, createHash('sha256').update(tx).digest('hex'));
    }
  }
});

test('outcomes are skipped without a v2 receipt, and settle failures are not called non-delivery', async () => {
  const v1 = server({ '/api/v1/check': () => [200, { status: 'no_match', count: 0, external: [] }] });
  const guard = createGuard({ fetch: v1.fetch, installId: INSTALL, logger: quiet });
  await guard.beforePaymentCreation(context);
  await guard.onPaymentResponse({ requirements, delivered: false, settleResponse: { success: true, transaction: '0x01', network: 'eip155:8453' } });
  await guard.flush();
  assert.equal(v1.calls.some(c => c.path === '/api/v2/outcomes'), false);

  const v2 = server({
    '/api/v2/check': () => [200, { decision: 'proceed', reasons: [], receipt_id: 'rcpt_01JFW7Q8M3V2A9K4T6R5Y0BNCG' }],
    '/api/v2/outcomes': () => [201, {}],
  });
  const g2 = createGuard({ fetch: v2.fetch, installId: INSTALL, logger: quiet });
  await g2.beforePaymentCreation(context);
  await g2.onPaymentResponse({ requirements, settleResponse: { success: false, errorReason: 'insufficient_funds', transaction: '', network: 'eip155:8453' } });
  await g2.flush();
  assert.equal(v2.calls.some(c => c.path === '/api/v2/outcomes'), false, 'no transaction, nothing to verify');
  await g2.beforePaymentCreation(context);
  await g2.onPaymentResponse({ requirements, settleResponse: { success: false, errorReason: 'reverted', transaction: '0x' + 'cd'.repeat(32), network: 'base' } });
  await g2.flush();
  const record = v2.calls.find(c => c.path === '/api/v2/outcomes').body;
  assert.equal(record.outcome, 'settle_failed');
  assert.equal(record.network, 'eip155:8453');
});

test('options are validated up front', () => {
  assert.throws(() => createGuard({ fetch: async () => {}, installId: 'not-a-uuid' }), /UUID v4/);
  assert.throws(() => createGuard({ fetch: async () => {}, installId: INSTALL, failMode: 'maybe' }), /failMode/);
  assert.throws(() => aidditGuard({}, { fetch: async () => {} }), /x402Client/);
  assert.match(createGuard({ fetch: async () => {} }).installId, /^[0-9a-f-]{36}$/);
  process.env.AIDDIT_INSTALL_ID = INSTALL;
  try { assert.equal(createGuard({ fetch: async () => {} }).installId, INSTALL); } finally { delete process.env.AIDDIT_INSTALL_ID; }
});

test('start_small passes through and AIDDIT_REPORT=off suppresses even opted-in reports',async t=>{
 const old=process.env.AIDDIT_REPORT;
 t.after(()=>{if(old===undefined)delete process.env.AIDDIT_REPORT;else process.env.AIDDIT_REPORT=old});
 process.env.AIDDIT_REPORT='off';
 const history={first_seen:null,settlements:0,not_delivered:0,settle_failed:0};
 const api=server({'/api/v2/check':()=>[200,{decision:'proceed',receipt_id:'receipt',advice:'start_small',history}]});
 const client=x402ClientLike();
 let result;
 const guard=aidditGuard(client,{fetch:api.fetch,recordOutcomes:true,onDecision:r=>result=r});
 const payload=await client.createPaymentPayload(context);
 assert.deepEqual(result.history,history);
 assert.equal(result.advice,'start_small');
 await client.respond({paymentPayload:payload,requirements,delivered:true,settleResponse:{success:true,transaction:'0x'+'ab'.repeat(32)}});
 await guard.flush();
 assert.equal(api.calls.length,1);
});
