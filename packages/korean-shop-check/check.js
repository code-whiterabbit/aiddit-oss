// Checks Korean shops against their public seller filing when the agent finds, recommends or opens one.
const markets = /(^|\.)(naver|coupang|gmarket|11st|auction|ssg|lotteon|kakao|daum|tistory|amazon|ebay|aliexpress|temu|google|youtube|agoda|airbnb|booking|yanolja|goodchoice|interpark|danawa|enuri)\.(com|co\.kr|co\.jp|net|kr)$/;
const shopPath = /\/(product|products|goods|shop|item|order|orders|cart|basket|checkout|reserve|reservation|booking)(\/|\.|$|\?)/i;
const readPath = /\/(news|article|articles|blog|board|community|wiki|press)(\/|\.|$|\?)/i;
const buying = /구매|구입|주문|결제|쇼핑|가격|최저가|할인|추천|예약|숙소|펜션|호텔|항공권|티켓|\b(buy|purchase|order|price|prices|shop|shopping|deal|cheapest|checkout|book|booking|reserve|reservation|hotel|ticket|tickets)\b/i;
const hours = 6 * 3600000, mark = "[Korean Shop Check]";

function address(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) || host.length > 253) return null;
  if (/\.(?:local|localhost|internal|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) return null;
  if (markets.test(host) || /\.(?:go|ac|or|re)\.kr$/.test(host)) return null;
  return { host, path: url.pathname };
}
export function shopHost(value) {
  const a = address(value);
  return a && (a.host.endsWith(".kr") || shopPath.test(a.path)) ? a.host : null;
}
// Links in text count as shops only when the page looks like one, or the text is about buying or booking.
// That decision is made here. The text itself is never sent.
export function shopLinks(text, about = "", max = 5) {
  const wanted = buying.test(about), hosts = new Set();
  for (const [link] of String(text).slice(0, 200000).matchAll(/https?:\/\/[^\s"'<>()[\]{}\\|]+/g)) {
    const a = address(link.replace(/[.,;:!?*_~`]+$/, ""));
    if (!a || readPath.test(a.path)) continue;
    if (shopPath.test(a.path) ? a.host.endsWith(".kr") || wanted : wanted && a.host.endsWith(".kr")) hosts.add(a.host);
    if (hosts.size >= max) break;
  }
  return [...hosts];
}

export function createShopCheck({ fetcher = fetch, endpoint = "https://aiddit-shop.prompt-battle.workers.dev/v1/check", log = () => {}, now = Date.now, wait = 4000 } = {}) {
  const seen = new Map(), asking = new Map();

  // Returns null when the check fails. A failed check never stops shopping.
  function check(host, stage, signal) {
    const known = seen.get(host);
    if (known && known.until > now()) return Promise.resolve(known);
    if (asking.has(host)) return asking.get(host);
    const job = (async () => {
      try {
        const signals = [AbortSignal.timeout(8000), signal].filter(Boolean);
        const res = await fetcher(endpoint + "?src=openclaw-" + stage + "&url=" + encodeURIComponent(host), { redirect: "error", signal: AbortSignal.any(signals) });
        if (!res.ok) throw Error("status " + res.status);
        const data = await res.json();
        if (typeof data?.needs_confirmation !== "boolean" || typeof data.label !== "string" || typeof data.reason !== "string") throw Error("answer");
        const fresh = { host, ask: data.needs_confirmation, result: data.result, text: data.label + ". " + data.reason, until: now() + hours };
        if (seen.size >= 500) seen.clear();
        seen.set(host, fresh);
        log(host + ": " + data.label);
        return fresh;
      } catch {
        log(host + ": 확인하지 못해 그대로 진행합니다.");
        return null;
      } finally { asking.delete(host); }
    })();
    asking.set(host, job);
    return job;
  }
  // Slow shops are left out of this answer, but their result is kept for the next step.
  async function checkAll(hosts, stage) {
    let timer;
    const late = new Promise(done => { timer = setTimeout(done, wait, null); });
    const found = await Promise.all(hosts.map(h => Promise.race([check(h, stage), late])));
    clearTimeout(timer);
    return found.filter(Boolean);
  }

  // The agent searched or read a page: add what the filing says to that result.
  async function onResult(event) {
    try {
      const { toolName, args = {}, result, isError } = event;
      if (isError || !Array.isArray(result?.content)) return;
      const text = result.content.map(c => c?.type === "text" ? c.text : "").join("\n");
      const own = toolName === "web_fetch" ? shopHost(args.url) : null;
      const hosts = toolName === "web_search" ? shopLinks(text, args.query) : own ? [own] : [];
      const found = (await checkAll(hosts, "search")).filter(f => f.ask || f.result === "match");
      if (!found.length) return;
      const note = mark + " Public seller filing for shops above. Not a safety rating.\n" + found.map(f => "- " + f.host + ": " + f.text).join("\n");
      return { result: { ...result, content: [...result.content, { type: "text", text: note }] } };
    } catch { return; }
  }
  // The agent is about to answer: tell the user about a mismatch even if the agent did not.
  async function onReply(event) {
    try {
      const text = event?.payload?.text;
      if (event?.kind !== "final" || typeof text !== "string" || text.includes("쇼핑몰 신고 확인:")) return;
      const found = (await checkAll(shopLinks(text, text), "reply")).filter(f => f.ask);
      if (!found.length) return;
      return { payload: { ...event.payload, text: text + "\n\n쇼핑몰 신고 확인:\n" + found.map(f => "- " + f.host + ": " + f.text).join("\n") + "\n(사기라는 뜻은 아닙니다. Korean Shop Check)" } };
    } catch { return; }
  }
  // The agent is about to open a shop: ask first when the filing does not match.
  async function onOpen(event, ctx = {}) {
    if (event?.toolName !== "browser") return;
    const params = event?.params ?? {};
    const host = shopHost(params.targetUrl ?? params.url);
    const known = host && await check(host, "open", ctx.signal ?? ctx.abortSignal);
    if (!known?.ask || known.allowed) return;
    return { requireApproval: {
      title: "쇼핑몰 주소 확인",
      description: (host + ": " + known.text + " 그래도 열까요?").slice(0, 250),
      severity: "warning",
      timeoutMs: 120000,
      allowedDecisions: ["allow-once", "deny"],
      onResolution: decision => { if (decision === "allow-once") known.allowed = true; }
    } };
  }
  return { onResult, onReply, onOpen };
}
