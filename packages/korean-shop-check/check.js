// Asks before the agent opens a Korean shop whose seller number does not match its public filing.
const markets = /(^|\.)(naver|coupang|gmarket|11st|auction|ssg|lotteon|kakao|amazon|ebay|aliexpress|temu|google|youtube)\.(com|co\.kr|co\.jp|net)$/;
const shopPath = /\/(product|products|goods|shop|item|order|orders|cart|basket|checkout)(\/|\.|$|\?)/i;
const hours = 6 * 3600000;

export function shopHost(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host) || host.length > 253) return null;
  if (/\.(?:local|localhost|internal|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) return null;
  if (markets.test(host) || /\.(?:go|ac|or|re)\.kr$/.test(host)) return null;
  return host.endsWith(".kr") || shopPath.test(url.pathname) ? host : null;
}

export function createShopCheck({ fetcher = fetch, endpoint = "https://aiddit-shop.prompt-battle.workers.dev/v1/check", log = () => {}, now = Date.now } = {}) {
  const seen = new Map();
  return async (event, ctx = {}) => {
    if (event?.toolName !== "browser") return;
    const params = event?.params ?? {};
    const host = shopHost(params.targetUrl ?? params.url);
    if (!host) return;
    let known = seen.get(host);
    if (!known || known.until < now()) {
      try {
        const signals = [AbortSignal.timeout(8000), ctx.signal ?? ctx.abortSignal].filter(Boolean);
        const res = await fetcher(endpoint + "?src=openclaw&url=" + encodeURIComponent(host), { redirect: "error", signal: AbortSignal.any(signals) });
        if (!res.ok) throw Error("status " + res.status);
        const data = await res.json();
        if (typeof data?.needs_confirmation !== "boolean" || typeof data.label !== "string" || typeof data.reason !== "string") throw Error("answer");
        known = { ask: data.needs_confirmation, text: data.label + ". " + data.reason, until: now() + hours };
        if (seen.size >= 500) seen.clear();
        seen.set(host, known);
        log(host + ": " + data.label);
      } catch {
        // A failed check never stops shopping.
        log(host + ": 확인하지 못해 그대로 진행합니다.");
        return;
      }
    }
    if (!known.ask) return;
    return { requireApproval: {
      title: "쇼핑몰 주소 확인",
      description: (host + ": " + known.text + " 그래도 열까요?").slice(0, 250),
      severity: "warning",
      timeoutMs: 120000,
      allowedDecisions: ["allow-once", "deny"],
      onResolution: decision => { if (decision === "allow-once") known.ask = false; }
    } };
  };
}
