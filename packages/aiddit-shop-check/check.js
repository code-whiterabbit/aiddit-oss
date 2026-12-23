// Checks a shop address when the agent finds, recommends or opens it: the seller filing for Korean shops,
// public scam report lists and the registration date for the rest.
const markets = /(^|\.)(naver|coupang|gmarket|11st|auction|ssg|lotteon|kakao|daum|tistory|amazon|ebay|aliexpress|temu|google|youtube|agoda|airbnb|booking|yanolja|goodchoice|interpark|danawa|enuri|walmart|target|bestbuy|costco|etsy|shopify|apple|expedia|hotels|trip|reddit|wikipedia|facebook|instagram|paypal|stripe)\.(com|org|net|kr|jp|de|fr|es|it|nl|ca|in|co\.kr|co\.jp|co\.uk|com\.au|com\.br|com\.mx)$/;
const shopPath = /\/(product|products|goods|shop|item|order|orders|cart|basket|checkout|reserve|reservation|booking)(\/|\.|$|\?)/i;
const readPath = /\/(news|article|articles|blog|board|community|wiki|press)(\/|\.|$|\?)/i;
const buying = /구매|구입|주문|결제|쇼핑|가격|최저가|할인|추천|예약|購入|通販|予約|注文|kaufen|bestellen|buchen|acheter|commander|réserver|comprar|reservar|숙소|펜션|호텔|항공권|티켓|\b(buy|purchase|order|price|prices|shop|shopping|deal|cheapest|checkout|book|booking|reserve|reservation|hotel|ticket|tickets|best)\b/i;
const strict = /구매|구입|쇼핑|사고 싶|살 만한|購入|通販|kaufen|acheter|comprar|\b(?:buy|buying|purchase|shop|shops|shopping|online stores?)\b/i;
const hours = 6 * 3600000, mark = "[Shop Check]";
const cart = /add to (?:cart|bag|basket)|proceed to checkout|장바구니|바로\s?구매|구매하기|カートに入れる|in den warenkorb|ajouter au panier|añadir al carrito/i;
const hangul = /[가-힣]/;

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
  const wanted = buying.test(about), home = strict.test(about), hosts = new Set();
  for (const [link] of String(text).slice(0, 200000).matchAll(/https?:\/\/[^\s"'<>()[\]{}\\|]+/g)) {
    const a = address(link.replace(/[.,;:!?*_~`]+$/, ""));
    if (!a || readPath.test(a.path)) continue;
    const korean = a.host.endsWith(".kr");
    if (shopPath.test(a.path) ? korean || wanted : korean ? wanted : home && a.path === "/") hosts.add(a.host);
    if (hosts.size >= max) break;
  }
  return [...hosts];
}

export function createShopCheck({ fetcher = fetch, endpoint = "https://aiddit-shop.prompt-battle.workers.dev/v1/check", log = () => {}, now = Date.now, wait = 4000, age = async () => "", language = "auto" } = {}) {
  const seen = new Map(), asking = new Map(), held = new Map(), told = new Set();
  let korean = language === "ko";
  const hear = text => { if (language === "auto") korean = hangul.test(text); };
  const say = f => korean ? f.ko : f.en;

  // Returns null when the check fails. A failed check never stops shopping.
  function check(host, stage, signal) {
    const known = seen.get(host);
    if (known && known.until > now()) return Promise.resolve(known);
    if (asking.has(host)) return asking.get(host);
    const job = (async () => {
      try {
        const since = await age();
        const signals = [AbortSignal.timeout(8000), signal].filter(Boolean);
        const res = await fetcher(endpoint + "?scope=world&src=openclaw-" + stage + (since ? "&age=" + since : "") + "&url=" + encodeURIComponent(host), { redirect: "error", signal: AbortSignal.any(signals) });
        if (!res.ok) throw Error("status " + res.status);
        const data = await res.json();
        if (typeof data?.needs_confirmation !== "boolean" || typeof data.label !== "string" || typeof data.reason !== "string") throw Error("answer");
        const fresh = { host, ask: data.needs_confirmation, result: data.result, ko: data.label + ". " + data.reason, en: (data.label_en ?? data.label) + ". " + (data.reason_en ?? data.reason), until: now() + hours };
        if (seen.size >= 500) seen.clear();
        seen.set(host, fresh);
        log(host + ": " + data.result);
        return fresh;
      } catch {
        log(host + ": no answer, continuing");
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
      if (toolName === "web_search") hear(String(args.query ?? ""));
      const page = toolName === "web_search" ? null : args.targetUrl ?? args.url ?? result.details?.url;
      const own = page && (shopHost(page) ?? (cart.test(text) ? address(page)?.host : null));
      const hosts = toolName === "web_search" ? shopLinks(text, args.query) : own ? [own] : [];
      const found = (await checkAll(hosts, "search")).filter(f => f.ask || f.result === "match");
      if (!found.length) return;
      const note = mark + " Public records for shops above: Korean seller filing, scam report lists, registration date. Not a safety rating.\n" + found.map(f => "- " + f.host + ": " + say(f)).join("\n");
      return { result: { ...result, content: [...result.content, { type: "text", text: note }] } };
    } catch { return; }
  }
  // The agent is about to answer: tell the user even if the agent did not. Chat apps get "block" messages and
  // no "final" one, so both count, and each shop is mentioned once for each turn.
  async function onReply(event) {
    try {
      const text = event?.payload?.text, turn = event?.runId ?? event?.sessionKey;
      if (!["final", "block"].includes(event?.kind) || typeof text !== "string" || !text.trim()) return;
      if (/^(?:쇼핑몰 주소 확인|Shop address check):$/m.test(text)) return;
      hear(text);
      const waiting = turn ? [...held].filter(entry => entry[1] === turn).map(([key]) => key.split(" ").at(-1)) : [];
      const hosts = [...new Set([...waiting, ...shopLinks(text, text)])].filter(h => !turn || !told.has(turn + " " + h));
      const found = (await checkAll(hosts, "reply")).filter(f => f.ask);
      if (!found.length) return;
      if (told.size >= 1000) told.clear();
      // Backticks keep chat apps from turning a flagged address into a link.
      if (turn) for (const f of found) told.add(turn + " " + f.host);
      return { payload: { ...event.payload, text: text + (korean ? "\n\n쇼핑몰 주소 확인:\n" : "\n\nShop address check:\n") + found.map(f => "- `" + f.host + "`: " + say(f)).join("\n") + (korean ? "\n(사기라는 뜻은 아닙니다. Shop Check)" : "\n(This does not mean fraud. Shop Check)") } };
    } catch { return; }
  }
  // The agent is about to open a shop: pause once so it can ask the user in the chat. Approval buttons are not
  // used, because OpenClaw refuses the page outright where they are not set up. The user's next message lifts it.
  async function onOpen(event, ctx = {}) {
    if (event?.toolName !== "browser") return;
    const params = event?.params ?? {};
    const host = shopHost(params.targetUrl ?? params.url);
    const known = host && await check(host, "open", ctx.signal ?? ctx.abortSignal);
    if (!known?.ask) return;
    const key = (ctx.sessionKey ?? "") + " " + host, turn = ctx.runId ?? event.runId ?? "", before = held.get(key);
    if (before !== undefined && (before === null || before !== turn || !turn) && (ctx.trigger ?? "user") === "user") { held.set(key, null); return; }
    if (held.size >= 500) held.clear();
    held.set(key, turn);
    return { block: true, blockReason: "Shop Check paused this page once. " + host + ": " + say(known) + " This does not mean fraud. Tell the user this and ask whether to continue. If they say yes, open it again in your next turn." };
  }
  return { onResult, onReply, onOpen };
}

// How long this copy has been installed, told once a day with a check that happens anyway. No identifier is made or sent.
export function installAge(store, now = Date.now) {
  let told = "";
  return async () => {
    try {
      const day = Math.floor(now() / 86400000);
      if (told === day) return "";
      told = day;
      const kept = await store.lookup("use");
      if (kept?.last === day) return "";
      const since = kept?.since ?? day, days = day - since;
      await store.register("use", { since, last: day });
      return days < 1 ? "new" : days < 7 ? "week1" : days < 14 ? "week2" : "later";
    } catch { return ""; }
  };
}
