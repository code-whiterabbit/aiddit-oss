// Checks a shop address when the agent finds, recommends or opens it: the seller filing for Korean shops,
// public scam report lists and the registration date for the rest.
const markets = /(^|\.)(naver|coupang|gmarket|11st|auction|ssg|lotteon|kakao|daum|tistory|amazon|ebay|aliexpress|temu|google|youtube|agoda|airbnb|booking|yanolja|goodchoice|interpark|danawa|enuri|walmart|target|bestbuy|costco|etsy|shopify|apple|expedia|hotels|trip|reddit|wikipedia|facebook|instagram|paypal|stripe)\.(com|org|net|kr|jp|de|fr|es|it|nl|ca|in|co\.kr|co\.jp|co\.uk|com\.au|com\.br|com\.mx)$/;
const shopPath = /\/(product|products|goods|shop|item|order|orders|cart|basket|checkout|reserve|reservation|booking)(\/|\.|$|\?)/i;
const readPath = /\/(news|article|articles|blog|board|community|wiki|press)(\/|\.|$|\?)/i;
const buying = /구매|구입|주문|결제|쇼핑|가격|최저가|할인|추천|예약|購入|通販|予約|注文|kaufen|bestellen|buchen|acheter|commander|réserver|comprar|reservar|숙소|펜션|호텔|항공권|티켓|\b(buy|purchase|order|price|prices|shop|shopping|deal|cheapest|checkout|book|booking|reserve|reservation|hotel|ticket|tickets|best)\b/i;
const strict = /구매|구입|쇼핑|사고 싶|살 만한|購入|通販|kaufen|acheter|comprar|\b(?:buy|buying|purchase|shop|shops|shopping|online stores?)\b/i;
const hours = 6 * 3600000, minutes = 10 * 60000, mark = "[Shop Check]";
// Search and page-reading tools: the built-in ones and those of the bundled Tavily and Firecrawl plugins.
export const tools = ["web_search", "web_fetch", "browser", "tavily_search", "tavily_extract", "firecrawl_search", "firecrawl_scrape"];
const searching = /_search$/;
const cart = /add to (?:cart|bag|basket)|proceed to checkout|장바구니|바로\s?구매|구매하기|カートに入れる|in den warenkorb|ajouter au panier|añadir al carrito/i;
const hangul = /[가-힣]/;
const korea = /\.(?:kr|xn--3e0b707e)$/; // .kr and .한국
// Every sentence the agent or the user reads is written here. The service only picks one by code and may add a
// date, so its answer can never carry instructions into the conversation. [ask first, English, Korean]
const facts = {
  listed: [true, "On a public report list. This address is on a public scam or phishing report list. Lists can be wrong, so check it yourself.", "신고 목록에 있음. 공개된 사기·피싱 신고 목록에 있는 주소입니다. 잘못 오른 것일 수도 있으니 직접 확인하세요."],
  new_domain: [true, "New address. This address was registered less than 90 days ago. New honest shops look like this too.", "새로 만든 주소. 등록한 지 90일이 안 된 주소입니다. 새로 연 정상 쇼핑몰일 수도 있습니다."],
  closed_registration: [true, "Different. The number on the shop matches its Korean seller filing, but that filing is closed or suspended.", "다름. 화면의 번호는 신고 자료와 같지만 신고가 폐업이나 정지 상태입니다."],
  other_number: [true, "Different. The seller number on the shop is not the one filed for this address. A shop that changed owner without updating its filing looks like this too.", "다름. 이 주소로 신고된 번호와 화면의 번호가 다릅니다. 사업자를 바꾸고 신고를 고치지 않은 곳도 이렇게 나옵니다."],
  no_domain: [true, "No working shop. This address does not exist.", "운영 화면 없음. 없는 주소입니다."],
  for_sale: [true, "No working shop. This address shows a domain sale or parking page.", "운영 화면 없음. 주소를 팔거나 광고만 보여 주는 화면입니다."],
  no_shop: [true, "No working shop. The front page looks closed, unfinished or blank.", "운영 화면 없음. 첫 화면이 종료 안내, 준비 중 안내 또는 빈 화면으로 보입니다."],
  no_page: [true, "No working shop. This address has no front page.", "운영 화면 없음. 이 주소에 첫 화면이 없습니다."],
  same_operator: [false, "Match. The seller number filed for this address is shown on the shop.", "일치. 이 주소로 신고된 사업자의 번호가 사이트에 있습니다."]
};

function address(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--3e0b707e)$/.test(host) || host.length > 253) return null;
  if (/\.(?:local|localhost|internal|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) return null;
  if (markets.test(host) || /\.(?:go|ac|or|re)\.kr$/.test(host)) return null;
  return { host, path: url.pathname };
}
export function shopHost(value) {
  const a = address(value);
  return a && (korea.test(a.host) || shopPath.test(a.path)) ? a.host : null;
}
// Links in text count as shops only when the page looks like one, or the text is about buying or booking.
// That decision is made here. The text itself is never sent.
export function shopLinks(text, about = "", max = 5) {
  const wanted = buying.test(about), home = strict.test(about), hosts = new Set();
  for (const [link] of String(text).slice(0, 200000).matchAll(/https?:\/\/[^\s"'<>()[\]{}\\|]+/g)) {
    // Korean and Japanese put particles right after a link: "https://shop.kr에서".
    const a = address(link.replace(/^(https?:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[\x21-\x7e]*)?)[^\x00-\x7f].*$/i, "$1").replace(/[.,;:!?*_~`]+$/, ""));
    if (!a || readPath.test(a.path)) continue;
    const korean = korea.test(a.host);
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
        if (typeof data?.code !== "string" || !/^[a-z_]{3,30}$/.test(data.code)) throw Error("answer");
        const [ask, en, ko] = Object.hasOwn(facts, data.code) ? facts[data.code] : [false];
        const day = data.code === "new_domain" && /^20\d\d-\d\d-\d\d$/.test(data.registered_on) ? data.registered_on : "";
        const fresh = { host, ask, match: data.code === "same_operator", en: en + (day && " Registered on " + day + "."), ko: ko + (day && " 등록일은 " + day + "입니다."), until: now() + (["unavailable", "unreachable"].includes(data.code) ? minutes : hours) };
        if (seen.size >= 500) seen.clear();
        seen.set(host, fresh);
        log(host + ": " + data.code);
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
      if (isError || !tools.includes(toolName) || !Array.isArray(result?.content)) return;
      const text = result.content.map(c => c?.type === "text" ? c.text : "").join("\n");
      const search = searching.test(toolName);
      if (search) hear(String(args.query ?? ""));
      const pages = search ? [] : Array.isArray(args.urls) ? args.urls.slice(0, 5) : [args.targetUrl ?? args.url ?? result.details?.url];
      // Text of several pages comes back together, so a cart in it says nothing about any one of them.
      const own = pages.map(p => shopHost(p) ?? (pages.length === 1 && cart.test(text) ? address(p)?.host : null)).filter(Boolean);
      const hosts = search ? shopLinks(text, args.query) : [...new Set(own)];
      const found = (await checkAll(hosts, "search")).filter(f => f.ask || f.match);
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
    const to = params.targetUrl ?? params.url, at = address(to)?.host, kept = seen.get(at);
    // A shop that already stood out in a search is paused on any of its pages, not only on product pages.
    const host = shopHost(to) ?? (kept?.ask && kept.until > now() ? at : null);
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
