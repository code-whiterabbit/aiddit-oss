// Checks a shop address when the agent finds, recommends or opens it: the seller filing for Korean shops,
// public scam report lists and the registration date for the rest. Marketplace sellers are checked by store name or number.
import { filed, market, sellerNumber, store, storeUrl } from "./party.js";
import { amountBand, isBooking, payHost, step } from "./steps.js";
const markets = /(^|\.)(naver|coupang|gmarket|11st|auction|ssg|lotteon|kakao|daum|tistory|amazon|ebay|aliexpress|temu|google|youtube|agoda|airbnb|booking|yanolja|goodchoice|interpark|danawa|enuri|walmart|target|bestbuy|costco|etsy|shopify|apple|expedia|hotels|trip|reddit|wikipedia|facebook|instagram|paypal|stripe)\.(com|org|net|kr|jp|de|fr|es|it|nl|ca|in|co\.kr|co\.jp|co\.uk|com\.au|com\.br|com\.mx)$/;
const shopPath = /\/(product|products|goods|shop|item|order|orders|cart|basket|checkouts?|reserve|reservation|booking)(\/|\.|$|\?)/i;
const readPath = /\/(news|article|articles|blog|board|community|wiki|press)(\/|\.|$|\?)/i;
const buying = /구매|구입|주문|결제|쇼핑|가격|최저가|할인|추천|예약|購入|通販|予約|注文|kaufen|bestellen|buchen|acheter|commander|réserver|comprar|reservar|숙소|펜션|호텔|항공권|티켓|\b(buy|purchase|order|price|prices|shop|shopping|deal|cheapest|checkout|book|booking|reserve|reservation|hotel|ticket|tickets|best)\b/i;
const strict = /구매|구입|쇼핑|사고 싶|살 만한|購入|通販|kaufen|acheter|comprar|\b(?:buy|buying|purchase|shop|shops|shopping|online stores?)\b/i;
const hours = 6 * 3600000, minutes = 10 * 60000, recent = 2 * 3600000, mark = "[Shop Check]";
// Search and page-reading tools: the built-in ones and those of the bundled Tavily and Firecrawl plugins.
export const tools = ["web_search", "web_fetch", "browser", "tavily_search", "tavily_extract", "firecrawl_search", "firecrawl_scrape"];
const searching = /_search$/;
const cart = /add to (?:cart|bag|basket)|proceed to checkout|장바구니|바로\s?구매|구매하기|カートに入れる|in den warenkorb|ajouter au panier|añadir al carrito/i;
const paused = "Shop Check paused this page once.";
const hangul = /[가-힣]/;
const korea = /\.(?:kr|xn--3e0b707e)$/; // .kr and .한국
// Every sentence the agent or the user reads is written here. The service only picks one by code and may add a
// date, so its answer can never carry instructions into the conversation. [ask first, English, Korean, worth a note even if not asking]
const facts = {
  listed: [true, "On a public report list. This address is on a public scam or phishing report list. Lists can be wrong, so check it yourself.", "신고 목록에 있음. 공개된 사기·피싱 신고 목록에 있는 주소입니다. 잘못 오른 것일 수도 있으니 직접 확인하세요."],
  new_domain: [true, "New address. This address was registered less than 90 days ago. New honest shops look like this too.", "새로 만든 주소. 등록한 지 90일이 안 된 주소입니다. 새로 연 정상 쇼핑몰일 수도 있습니다."],
  closed_registration: [true, "Different. The number on the shop matches its Korean seller filing, but that filing is closed or suspended.", "다름. 화면의 번호는 신고 자료와 같지만 신고가 폐업이나 정지 상태입니다."],
  other_number: [true, "Different. The seller number on the shop is not the one filed for this address. A shop that changed owner without updating its filing looks like this too.", "다름. 이 주소로 신고된 번호와 화면의 번호가 다릅니다. 사업자를 바꾸고 신고를 고치지 않은 곳도 이렇게 나옵니다."],
  no_domain: [true, "No working shop. This address does not exist.", "운영 화면 없음. 없는 주소입니다."],
  for_sale: [true, "No working shop. This address shows a domain sale or parking page.", "운영 화면 없음. 주소를 팔거나 광고만 보여 주는 화면입니다."],
  no_shop: [true, "No working shop. The front page looks closed, unfinished or blank.", "운영 화면 없음. 첫 화면이 종료 안내, 준비 중 안내 또는 빈 화면으로 보입니다."],
  no_page: [true, "No working shop. This address has no front page.", "운영 화면 없음. 이 주소에 첫 화면이 없습니다."],
  same_operator: [false, "Match. The seller number filed for this address is shown on the shop.", "일치. 이 주소로 신고된 사업자의 번호가 사이트에 있습니다.", true],
  store_filed: [false, "Filed. A Korean seller filing for this store address is open. It was not compared with the number on the page.", "신고 있음. 이 상점 주소로 낸 신고가 정상영업 상태입니다. 화면의 번호와는 맞춰 보지 않았습니다.", true],
  store_closed: [false, "Only closed filings. Every seller filing for this store address is closed or suspended. A store that filed again under a new business looks like this too.", "닫힌 신고만 있음. 이 상점 주소로 낸 신고가 모두 폐업, 말소 또는 휴업 상태입니다. 사업자를 바꾸고 신고를 새로 낸 곳도 이렇게 나옵니다.", true],
  seller_filed: [false, "Filed. The seller number shown on the page has an open Korean seller filing. A copied number looks like this too.", "신고 있음. 화면에 적힌 판매자 번호가 정상영업으로 신고되어 있습니다. 번호를 베껴 적은 곳도 이렇게 나옵니다.", true],
  seller_closed: [true, "Only closed filings. Every Korean filing under the seller number shown on the page is closed or suspended.", "닫힌 신고만 있음. 화면에 적힌 판매자 번호의 신고가 모두 폐업, 말소 또는 휴업 상태입니다."]
};
// The report lists were read, but how old the address is stays open. A note for the agent only, never a reason to pause.
// Servers before 2026-12-26 do not send registration_check, and then nothing is added.
const undated = {
  failed: ["No report found, but the registration date could not be checked, so it is not known whether the address is new.", "신고 기록 없음. 등록일은 확인하지 못했습니다. 새 주소인지 알 수 없습니다."],
  not_available: ["No report found, but no registration date is available for this address, so it is not known whether it is new.", "신고 기록 없음. 등록일을 알 수 없는 주소라 새 주소인지 알 수 없습니다."]
};
const siteOf = host => host.split(".").slice(/\.(?:co|com|or|ne|net|org)\.[a-z]{2}$/.test(host) ? -3 : -2).join(".");
const hostOf = value => { try { return new URL(value).hostname.toLowerCase(); } catch { return ""; } };
const pageOf = value => { try { const u = new URL(value); return u.host + u.pathname + u.search; } catch { return ""; } };
// A checked party is written as "shop.kr", "smartstore.naver.com/name", or either marketplace form with "#number".
const nameOf = key => key.split("#")[0];
const whoOf = key => key.includes("/") ? nameOf(key) : key;
const placeOf = key => siteOf(key.split(/[/#]/)[0]);
const labelOf = (key, korean) => key.includes("#") && !key.includes("/") ? korean ? nameOf(key) + " 판매자" : "seller on " + nameOf(key) : nameOf(key);
function seller(url, text) {
  const inside = store(url), number = sellerNumber(url, text);
  return number ? (inside ?? siteOf(market(url))) + "#" + number : inside;
}

function address(value) {
  let url;
  try { url = new URL(String(value)); } catch { return null; }
  const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^www\./, "");
  if (!/^https?:$/.test(url.protocol) || url.username || url.password || url.port) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+(?:[a-z]{2,63}|xn--3e0b707e)$/.test(host) || host.length > 253) return null;
  if (/\.(?:local|localhost|internal|lan|home|corp|test|example|invalid|onion|arpa)$/.test(host)) return null;
  if (markets.test(host) || payHost(host) || /\.(?:go|ac|or|re)\.kr$/.test(host)) return null;
  return { host, path: url.pathname };
}
export function shopHost(value) {
  const a = address(value);
  return a && (korea.test(a.host) || shopPath.test(a.path)) ? a.host : null;
}
// Korean and Japanese put particles right after a link: "https://shop.kr에서".
const linksIn = text => [...String(text).slice(0, 200000).matchAll(/https?:\/\/[^\s"'<>()[\]{}\\|]{1,2000}/g)].map(([link]) => link.replace(/^(https?:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[\x21-\x7e]*)?)[^\x00-\x7f].*$/i, "$1").replace(/[.,;:!?*_~`]+$/, ""));
// Links in text count as shops only when the page looks like one, or the text is about buying or booking.
// That decision is made here. The text itself is never sent.
export function shopLinks(text, about = "", max = 5) {
  const wanted = buying.test(about), home = strict.test(about), hosts = new Set();
  for (const link of linksIn(text)) {
    if (hosts.size >= max) break;
    const inside = store(link), a = address(link);
    // Marketplaces abroad have no public filing to compare with, so their stores are not sent from search results.
    if (inside) { if (filed(inside)) hosts.add(inside); continue; }
    if (!a || readPath.test(a.path)) continue;
    const korean = korea.test(a.host);
    if (shopPath.test(a.path) ? korean || wanted : korean ? wanted : home && a.path === "/") hosts.add(a.host);
  }
  return [...hosts];
}

// One memory for every copy of the plugin that OpenClaw starts. It lives in this file, which is loaded once.
export const memory = { shops: {}, orders: {} };
export function createShopCheck({ fetcher = fetch, service = "https://aiddit-shop.prompt-battle.workers.dev/v1/", log = () => {}, now = Date.now, wait = 4000, age = async () => "", language = "auto", record = false, orders, memory = {} } = {}) {
  // OpenClaw 2026.6 starts a plugin twice and gives each copy some of the events, so both copies share one memory.
  const maps = Object.fromEntries(["seen", "asking", "held", "told", "sent", "pages", "trails", "heard", "calls"].map(name => [name, new Map()]));
  const { seen, asking, held, told, sent, pages, trails, heard, calls } = Object.assign(memory, { ...maps, ...memory });
  const hear = text => { memory.korean = hangul.test(text); }, korean = () => language === "auto" ? Boolean(memory.korean) : language === "ko";
  const say = f => korean() ? f.ko : f.en;
  const line = f => labelOf(f.key, korean()) + ": " + say(f);
  const keep = (map, key, value, most = 500) => { if (map.size >= most && !map.has(key)) map.delete(map.keys().next().value); map.set(key, value); };

  // Returns null when the check fails. A failed check never stops shopping.
  function check(key, stage, signal) {
    const known = seen.get(key);
    if (known && known.until > now()) return Promise.resolve(known);
    if (asking.has(key)) return asking.get(key);
    const job = (async () => {
      try {
        const since = await age(), number = key.split("#")[1], src = "openclaw-" + stage;
        const url = nameOf(key).includes("/") ? storeUrl(nameOf(key)) : number ? "https://" + nameOf(key) + "/" : key;
        const signals = [AbortSignal.timeout(8000), signal].filter(Boolean), how = { redirect: "error", signal: AbortSignal.any(signals) };
        // A seller number goes in the body, because addresses end up in logs.
        const res = await (number
          ? fetcher(service + "check", { ...how, method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url, number, src, ...(since && { age: since }), ...(record && { record }) }) })
          : fetcher(service + "check?scope=world&src=" + src + (since ? "&age=" + since : "") + (record ? "&record=1" : "") + "&url=" + encodeURIComponent(url), how));
        if (!res.ok) throw Error("status " + res.status);
        const data = await res.json();
        if (typeof data?.code !== "string" || !/^[a-z_]{3,30}$/.test(data.code)) throw Error("answer");
        const open = data.code === "no_report" && Object.hasOwn(undated, data.registration_check) ? undated[data.registration_check] : null;
        const [ask, en, ko, info = false] = open ? [false, ...open, true] : Object.hasOwn(facts, data.code) ? facts[data.code] : [false];
        const day = data.code === "new_domain" && /^20\d\d-\d\d-\d\d$/.test(data.registered_on) ? data.registered_on : "";
        const id = typeof data.check_id === "string" && /^[\w-]{8,420}\.[\w-]{22}$/.test(data.check_id) ? data.check_id : "";
        const fresh = { key, id, ask, info, en: en + (day && " Registered on " + day + "."), ko: ko + (day && " 등록일은 " + day + "입니다."), until: now() + (["unavailable", "unreachable"].includes(data.code) || data.registration_check === "failed" ? minutes : hours) };
        keep(seen, key, fresh);
        log(nameOf(key) + ": " + data.code);
        return fresh;
      } catch {
        log(nameOf(key) + ": no answer, continuing");
        return null;
      } finally { asking.delete(key); }
    })();
    asking.set(key, job);
    return job;
  }
  // Slow shops are left out of this answer, but their result is kept for the next step.
  async function checkAll(keys, stage) {
    let timer;
    const late = new Promise(done => { timer = setTimeout(done, wait, null); });
    const found = await Promise.all(keys.map(k => Promise.race([check(k, stage), late])));
    clearTimeout(timer);
    return found.filter(Boolean);
  }
  // Tells the service how far the agent went with a shop it already checked: the check number, the step, and after a
  // warning whether it stopped or went on. Each step is sent once in six hours for each chat, and never waited for.
  function note(session = "", tool, stage, found, choice = "", kind = "") {
    if (!record) return;
    const events = [];
    for (const f of found) {
      const base = session + " " + whoOf(f.key) + " " + stage + " ", fresh = c => !(sent.get(base + c) > now() - hours);
      if (!f.id || !fresh(choice) || !choice && !(fresh("paused") && fresh("continued"))) continue;
      keep(sent, base + choice, now(), 2000);
      events.push({ id: f.id, stage, ...(choice && { choice }), ...(kind && { kind }) });
    }
    if (events.length) Promise.resolve().then(() => fetcher(service + "events", { method: "POST", redirect: "error", signal: AbortSignal.timeout(8000), headers: { "content-type": "application/json" }, body: JSON.stringify({ src: "openclaw-" + tool, events }) })).catch(() => {});
  }

  // Which shop a page in the browser belongs to. Payment companies and marketplace order pages do not say, so they
  // count for the page this chat had open just before, and only when there is no doubt which seller that was.
  const trailOf = session => { if (!trails.has(session)) keep(trails, session, { stores: new Map(), last: null, paying: null }, 200); return trails.get(session); };
  function visit(trail, url, own) {
    const host = hostOf(url), key = own ?? address(url)?.host;
    if (payHost(host)) return;
    if (key) trail.last = { key, at: now() };
    else if (trail.last && placeOf(trail.last.key) !== siteOf(host)) trail.last = null;
    if (own && /[/#]/.test(own)) keep(trail.stores, whoOf(own), now(), 50);
  }
  function payee(trail, url) {
    const host = hostOf(url), own = address(url)?.host, last = trail.last?.at > now() - recent ? trail.last.key : null;
    if (own || !last || !payHost(host) && placeOf(last) !== siteOf(host)) return own ?? null;
    const beside = [...trail.stores].filter(([k, at]) => at > now() - recent && placeOf(k) === placeOf(last));
    return beside.length > 1 ? null : last;
  }
  // The person to ask about an order later. A helper session has no person in it, so the one chat in use is taken.
  function buyer(session) {
    const at = heard.get(session), others = [...heard].filter(([, h]) => h.at > now() - recent);
    const [to, who] = at ? [session, at] : others.length === 1 ? others[0] : [others.length ? null : session, null];
    return to === null || who?.group ? null : { session: to, sender: who?.sender ?? "" };
  }
  async function onPage(session, url, text, own) {
    const trail = trailOf(session);
    visit(trail, url, own);
    const key = own ?? payee(trail, url);
    if (!key) return;
    const paying = trail.paying?.at > now() - recent && placeOf(trail.paying.key) === placeOf(key) ? trail.paying : null;
    const at = step(url, text, Boolean(paying));
    if (!at) return;
    const known = at === "ordered" ? await check(key, "browser") : (await checkAll([key], "browser"))[0];
    if (!known) return;
    const kind = paying?.kind || (isBooking(url, text) ? "booking" : ""), band = amountBand(text) || paying?.band || 0;
    note(session, "browser", at, [known], "", kind);
    if (at === "checkout") { trail.paying = { key, at: now(), band, kind }; return known; }
    const to = buyer(session);
    if (record && orders && known.id && to) await orders.add({ ...to, key: whoOf(key), label: labelOf(key, korean()), id: known.id, band, kind: kind || "shop" });
  }

  // The agent searched or read a page: add what the filing says to that result.
  async function onResult(event, ctx = {}) {
    try {
      const { toolName, args = {}, result, isError } = event;
      if (isError || !tools.includes(toolName) || !Array.isArray(result?.content)) return;
      const text = result.content.map(c => c?.type === "text" ? c.text : "").join("\n");
      // OpenClaw 2026.6 also hands over the pause below as if it were a page.
      if (text.includes(paused)) return;
      const search = searching.test(toolName), browser = toolName === "browser", session = ctx.sessionKey ?? calls.get(event.toolCallId) ?? "";
      if (search) hear(String(args.query ?? ""));
      const read = search ? [] : Array.isArray(args.urls) ? args.urls.slice(0, 5) : [browser ? result.details?.url ?? args.targetUrl ?? args.url : args.targetUrl ?? args.url ?? result.details?.url];
      // Text of several pages comes back together, so a cart or a number in it says nothing about any one of them.
      const alone = read.length === 1;
      const own = read.map(p => {
        const inside = seller(p, alone ? text : "");
        if (inside?.includes("#")) keep(pages, pageOf(p), inside);
        return inside ?? pages.get(pageOf(p)) ?? shopHost(p) ?? (alone && cart.test(text) ? address(p)?.host : null);
      }).filter(Boolean);
      const keys = search ? shopLinks(text, args.query) : [...new Set(own)];
      const found = await checkAll(keys, search ? "search" : browser ? "browser" : "fetch");
      if (search) note(session, "search", "found", found);
      const paying = browser ? await onPage(session, read[0], text, own[0] ?? null) : null;
      if (!search && !(browser && step(read[0], text, true))) note(session, browser ? "browser" : "fetch", "opened", found);
      const list = found.filter(f => f.ask || f.info);
      if (paying?.ask && !list.includes(paying)) list.push(paying);
      if (!list.length) return;
      const head = paying?.ask ? " This is a payment page. Tell the user what is listed here before paying." : " Public records for shops above: Korean seller filing, scam report lists, registration date. Not a safety rating.";
      return { result: { ...result, content: [...result.content, { type: "text", text: mark + head + "\n" + list.map(f => "- " + line(f)).join("\n") }] } };
    } catch { return; }
  }
  // The agent is about to answer: tell the user even if the agent did not. Chat apps get "block" messages and
  // no "final" one, so both count, and each shop is mentioned once for each turn.
  async function onReply(event, ctx = {}) {
    try {
      const text = event?.payload?.text, session = event?.sessionKey ?? ctx.sessionKey ?? "", turn = event?.runId ?? event?.sessionKey;
      if (!["final", "block"].includes(event?.kind) || typeof text !== "string" || !text.trim()) return;
      if (/^(?:쇼핑몰 주소 확인|Shop address check):$/m.test(text)) return;
      hear(text);
      const waiting = turn ? [...held].filter(entry => entry[1] === turn).map(([key]) => key.split(" ").at(-1)) : [];
      const linked = [...new Set([...shopLinks(text, text), ...linksIn(text).map(l => pages.get(pageOf(l))).filter(Boolean)])];
      const checked = await checkAll([...new Set([...waiting, ...linked])].filter(k => !turn || !told.has(turn + " " + k)), "reply");
      note(session, "reply", "recommended", checked.filter(f => linked.includes(f.key)));
      const found = checked.filter(f => f.ask), at = heard.get(session);
      if (turn) for (const f of found) keep(told, turn + " " + f.key, 1, 1000);
      // Backticks keep chat apps from turning a flagged address into a link.
      const warning = !found.length ? "" : (korean() ? "\n\n쇼핑몰 주소 확인:\n" : "\n\nShop address check:\n") + found.map(f => "- `" + labelOf(f.key, korean()) + "`: " + say(f)).join("\n") + (korean() ? "\n(사기라는 뜻은 아닙니다. Shop Check)" : "\n(This does not mean fraud. Shop Check)");
      // The question about an earlier order goes only to a person who has just written, never into a group.
      const question = record && orders && !warning && at && !at.group && at.at > now() - minutes ? await orders.question(session, at.sender, korean()) : "";
      if (!warning && !question) return;
      return { payload: { ...event.payload, text: text + warning + (question && "\n\n" + question) } };
    } catch { return; }
  }
  // The person wrote something. Only a plain answer to the question above is taken here. Nothing else is read, kept or sent.
  async function onMessage(event, ctx = {}) {
    try {
      const session = event?.sessionKey ?? ctx.sessionKey;
      if (!session || typeof event?.content !== "string") return;
      const sender = String(event.senderId ?? ctx.senderId ?? ""), group = event.isGroup === true || /:(?:group|channel|thread|topic)s?:/.test(session);
      heard.delete(session); keep(heard, session, { at: now(), sender, group }, 200);
      const reply = record && orders && !group ? await orders.answer(session, sender, event.content) : null;
      if (reply) return { handled: true, text: reply.text };
    } catch { return; }
  }
  // The agent is about to open a shop: pause once so it can ask the user in the chat. Approval buttons are not
  // used, because OpenClaw refuses the page outright where they are not set up. The user's next message lifts it.
  async function onOpen(event, ctx = {}) {
    if (event?.toolName !== "browser") return;
    // OpenClaw 2026.6 does not say which chat a result belongs to, but it does here.
    const call = ctx.toolCallId ?? event.toolCallId;
    if (call && ctx.sessionKey) keep(calls, call, ctx.sessionKey);
    const params = event?.params ?? {};
    const to = params.targetUrl ?? params.url, at = address(to)?.host, kept = seen.get(at);
    // A shop that already stood out in a search is paused on any of its pages, not only on product pages.
    const key = store(to) ?? pages.get(pageOf(to)) ?? shopHost(to) ?? (kept?.ask && kept.until > now() ? at : null);
    const known = key && await check(key, "open", ctx.signal ?? ctx.abortSignal);
    if (!known) return;
    if (!known.ask) { if (!step(to, "", false)) note(ctx.sessionKey, "open", "opened", [known]); return; }
    const pause = (ctx.sessionKey ?? "") + " " + key, turn = ctx.runId ?? event.runId ?? "", before = held.get(pause);
    if (before !== undefined && (before === null || before !== turn || !turn) && (ctx.trigger ?? "user") === "user") { held.set(pause, null); note(ctx.sessionKey, "open", "opened", [known], "continued"); return; }
    keep(held, pause, turn);
    note(ctx.sessionKey, "open", "opened", [known], "paused");
    return { block: true, blockReason: paused + " " + line(known) + " This does not mean fraud. Tell the user this and ask whether to continue. If they say yes, open it again in your next turn." };
  }
  return { onResult, onReply, onMessage, onOpen };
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
