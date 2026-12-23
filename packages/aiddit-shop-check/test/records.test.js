import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { createShopCheck, shopLinks } from "../check.js";
import { createOrders } from "../orders.js";
import { store, storeUrl } from "../party.js";
import { screens } from "./screens.js";

const memory = () => { const m = new Map(); return { register: async (k, v) => { m.set(k, v); }, lookup: async k => m.get(k), delete: async k => m.delete(k), entries: async () => [...m].map(([key, value]) => ({ key, value })) }; };
const text = t => [{ type: "text", text: t }];
const search = (query, body) => ({ toolName: "web_search", args: { query }, result: { content: text(body) } });
const page = (url, body = "", toolName = "browser") => ({ toolName, args: toolName === "browser" ? { action: "snapshot" } : { url }, result: { content: text(body), details: { url } } });
const open = targetUrl => ({ toolName: "browser", params: { action: "open", targetUrl } });
const id = code => "Ym9keS1vZi10aGU" + code.replaceAll("_", "") + ".abcdefghijklmnopqrstuv";
const pay = screens.find(s => s[1] === "카페24")[3], done = screens.find(s => s[0] === "ordered" && s[1] === "카페24")[3];

function setup(codes = {}, more = {}) {
  const s = { at: 1e12, asked: [], events: [], ordered: [], sent: [] };
  s.shop = createShopCheck({ record: true, now: () => s.at, orders: { add: async o => { s.ordered.push(o); }, question: async () => "", answer: async () => undefined }, fetcher: async (url, init) => {
    const u = new URL(url), body = init?.body ? JSON.parse(init.body) : null;
    s.sent.push(url + (init?.body ?? ""));
    if (u.pathname.endsWith("/events")) { for (const e of body.events) s.events.push([body.src, e.stage, e.choice ?? "", e.kind ?? "", e.id].filter(Boolean).join(" ")); return Response.json({ recorded: body.events.length }); }
    const key = body ? body.url + "#" + body.number : u.searchParams.get("url");
    s.asked.push(key);
    const code = codes[key] ?? "not_listed";
    return Response.json({ code, check_id: id(code) });
  }, ...more });
  const ctx = (runId = "r1", extra) => ({ sessionKey: "chat", runId, trigger: "user", ...extra });
  s.result = (e, c = ctx()) => s.shop.onResult(e, c);
  s.open = (url, run = "r1") => s.shop.onOpen(open(url), ctx(run));
  s.say = (t, run = "r1") => s.shop.onReply({ kind: "final", runId: run, sessionKey: "chat", payload: { text: t } }, {});
  s.stages = () => s.events.map(e => e.split(" ").slice(1, -1).join(" "));
  return s;
}
test("one purchase leaves its steps in order: found, recommended, paused, continued, checkout, ordered", async () => {
  const s = setup({ "deal.kr": "new_domain" });
  await s.result(search("운동화 구매", "https://deal.kr/product/1"));
  await s.say("https://deal.kr/product/1 을 추천합니다");
  assert.equal((await s.open("https://deal.kr/product/1", "r2")).block, true);
  assert.equal(await s.open("https://deal.kr/product/1", "r3"), undefined);
  await s.result(page("https://deal.kr/product/1", "장바구니 구매하기"), { sessionKey: "chat", runId: "r3" });
  await s.result(page("https://deal.kr/order/orderform.html", pay), { sessionKey: "chat", runId: "r3" });
  await s.result(page("https://deal.kr/order/order_result.html?order_id=20261223-0000123", done), { sessionKey: "chat", runId: "r3" });
  assert.deepEqual(s.stages(), ["found", "recommended", "opened paused", "opened continued", "checkout", "ordered"]);
  assert.deepEqual(s.asked, ["deal.kr"], "steps are sent from the kept answer without asking again");
  assert.deepEqual(s.ordered, [{ session: "chat", sender: "", key: "deal.kr", label: "deal.kr", id: id("new_domain"), band: 3, kind: "shop" }]);
  assert.ok(s.events.every(e => e.endsWith(id("new_domain"))));
});
test("the same step is sent once in six hours for each chat", async () => {
  const s = setup();
  for (let i = 0; i < 3; i++) await s.result(page("https://deal.kr/order/orderform.html", pay));
  assert.deepEqual(s.stages(), ["checkout"]);
  s.at += 7 * 3600000; await s.result(page("https://deal.kr/order/orderform.html", pay));
  assert.equal(s.events.length, 2);
});
test("nothing private leaves: no search words, product, path, amount, order number or chat", async () => {
  const s = setup();
  await s.result(search("비밀단어 구매", "https://deal.kr/product/secret-item?token=abc"));
  await s.say("https://deal.kr/product/secret-item?token=abc 추천");
  await s.result(page("https://deal.kr/order/orderform.html?name=hong", pay + " 홍길동 010-1234-5678"));
  await s.result(page("https://deal.kr/order/order_result.html?order_id=20261223-0000123", done + " 홍길동"));
  const all = decodeURIComponent(s.sent.join("\n"));
  assert.equal(s.stages().join(), "found,recommended,checkout,ordered");
  assert.doesNotMatch(all, /비밀단어|secret-item|token|orderform|order_result|0000123|56,?000|홍길동|010|"chat"|hong/);
  for (const line of s.sent.filter(l => l.includes("/events"))) assert.deepEqual(Object.keys(JSON.parse(line.slice(line.indexOf("{"))).events[0]).filter(k => !["id", "stage", "choice", "kind"].includes(k)), []);
});
test("recording off sends only the check, with no steps, orders or record mark", async () => {
  const s = setup({}, { record: false });
  await s.result(search("운동화 구매", "https://deal.kr/product/1")); await s.say("https://deal.kr/ 추천");
  await s.result(page("https://deal.kr/order/orderform.html", pay)); await s.result(page("https://deal.kr/order/order_result.html", done));
  assert.equal(s.events.length + s.ordered.length, 0); assert.ok(s.sent.length && s.sent.every(u => !u.includes("record")));
  const on = setup(); await on.result(search("운동화 구매", "https://deal.kr/")); assert.match(on.sent[0], /[?&]record=1(&|$)/);
});
test("any site is checked at its payment page, and a flagged one is told before paying", async () => {
  const s = setup({ "a-tool.com": "listed" });
  const out = await s.result(page("https://a-tool.com/billing/checkout", "Card number Billing address Total $20.00 Subscribe"));
  assert.deepEqual(s.asked, ["a-tool.com"]); assert.match(out.result.content[1].text, /before paying[^]*a-tool\.com: On a public report list/i);
  assert.equal(await s.result(page("https://docs.a-tool.com/guide", "how to pay")), undefined);
});
test("a payment company's page counts for the shop that sent the buyer there", async () => {
  const s = setup();
  await s.result(page("https://deal.kr/product/1", "장바구니"));
  await s.result(page("https://pay.kcp.co.kr/order/pay", "결제수단 신용카드 총 결제금액 56,000원 결제하기 배송지"));
  assert.deepEqual(s.asked, ["deal.kr"]); assert.deepEqual(s.stages(), ["opened", "checkout"]);
  await s.result(page("https://deal.kr/shop/orderinquiryview.php", "주문이 접수되었습니다. 주문번호 1"));
  assert.deepEqual(s.stages(), ["opened", "checkout", "ordered"]); assert.equal(s.ordered[0].band, 3);
  const none = setup(); await none.result(page("https://pay.kcp.co.kr/order/pay", pay)); assert.equal(none.sent.length, 0);
  const moved = setup(); await moved.result(page("https://deal.kr/product/1", "장바구니")); await moved.result(page("https://other-site.com/plan", "Our plan"));
  await moved.result(page("https://www.paypal.com/checkoutnow", "Payment method Shipping address Total $20.00 Pay now")); assert.deepEqual(moved.asked, ["deal.kr", "other-site.com"], "the page left last is the one being paid");
  const away = setup(); await away.result(page("https://deal.kr/product/1", "장바구니")); await away.result(page("https://www.coupang.com/vp/products/1", "바로구매"));
  await away.result(page("https://pay.toss.im/pay", pay)); assert.deepEqual(away.stages(), ["opened"], "an unknown seller in between leaves it open");
});
test("fetched pages are never taken for a purchase", async () => {
  const s = setup();
  await s.result(page("https://deal.kr/order/order_result.html", done, "web_fetch"));
  assert.deepEqual(s.stages(), ["opened"]); assert.match(s.events[0], /^openclaw-fetch /);
});
test("marketplace sellers are checked by store name, with no product or path", async () => {
  const s = setup({ "smartstore.naver.com/good-shop": "store_filed", "smartstore.naver.com/old-shop": "store_closed" });
  const out = await s.result(search("운동화 구매", "https://smartstore.naver.com/good-shop/products/123?NaPm=x https://smartstore.naver.com/old-shop https://www.ebay.com/str/some-shop https://www.coupang.com/vp/products/1"));
  assert.deepEqual(s.asked, ["smartstore.naver.com/good-shop", "smartstore.naver.com/old-shop"]);
  assert.match(out.result.content[1].text, /good-shop: 신고 있음[^]*old-shop: 닫힌 신고만 있음/);
  assert.equal(await s.say("https://smartstore.naver.com/old-shop 추천"), undefined, "a closed filing alone does not worry the user");
  assert.equal(await s.open("https://smartstore.naver.com/old-shop/products/9"), undefined);
});
test("a seller number shown on a marketplace page is checked, and its page is remembered", async () => {
  const url = "https://item.gmarket.co.kr/Item?goodscode=123", key = "https://gmarket.co.kr/#9990000035";
  const s = setup({ [key]: "seller_closed" }, { language: "ko" });
  const out = await s.result(page(url, "상호 가게 사업자등록번호 999-00-00035 대표자 홍길동 전화 02-123-4567 지마켓 사업자등록번호 220-81-83676", "web_fetch"));
  assert.deepEqual(s.asked, [key]); assert.doesNotMatch(s.sent.join(), /홍길동|goodscode|02-123/); assert.match(out.result.content[1].text, /gmarket\.co\.kr 판매자: 닫힌 신고만 있음/);
  assert.match((await s.say("추천: " + url)).payload.text, /닫힌 신고만 있음/);
  assert.equal((await s.open(url, "r2")).block, true);
});
test("a marketplace order goes to a seller only when just one was seen there", async () => {
  const cart = ["https://order.pay.naver.com/orderSheet/1", "결제수단 총 결제금액 30,000원 배송지 결제하기"];
  const one = setup(); await one.result(page("https://smartstore.naver.com/good-shop/products/1")); await one.result(page(...cart));
  assert.deepEqual(one.stages(), ["opened", "checkout"]);
  const two = setup(); await two.result(page("https://smartstore.naver.com/good-shop/products/1")); await two.result(page("https://smartstore.naver.com/two-shop/products/1")); await two.result(page(...cart));
  assert.deepEqual(two.stages(), ["opened", "opened"]);
  const g = setup(), item = (n, no) => page("https://item.gmarket.co.kr/Item?goodscode=" + n, "판매자 사업자등록번호 " + no);
  await g.result(item(1, "999-00-00035")); await g.result(item(2, "220-81-62517")); await g.result(item(3, "120-88-00767")); await g.result(item(4, "124-81-00998"));
  assert.deepEqual(g.stages(), ["opened", "opened"], "two sellers on one marketplace are two parties, and marketplace numbers are not sellers");
});
test("the question goes under a reply only right after the person wrote, never in groups", async () => {
  const questions = [], orders = { add: async () => {}, question: async (...a) => { questions.push(a); return "Q?"; }, answer: async (s, who, t) => t === "받음" ? { text: "thanks" } : undefined };
  const s = setup({}, { orders });
  const hear = (content, more) => s.shop.onMessage({ content, sessionKey: "chat", senderId: "7", ...more }, {});
  assert.equal(await s.say("안녕하세요"), undefined);
  assert.equal(await hear("안녕"), undefined);
  assert.equal((await s.say("안녕하세요")).payload.text, "안녕하세요\n\nQ?"); assert.deepEqual(questions[0], ["chat", "7", true]);
  assert.deepEqual(await hear("받음"), { handled: true, text: "thanks" });
  s.at += 11 * 60000; assert.equal(await s.say("예약 작업 결과"), undefined);
  await hear("안녕", { isGroup: true }); assert.equal(await s.say("안녕하세요"), undefined);
  assert.equal(await hear("받음", { isGroup: true }), undefined);
});
test("an order made by a helper session is asked in the one chat the person uses", async () => {
  const s = setup(), hear = (sessionKey, more) => s.shop.onMessage({ content: "사 줘", sessionKey, senderId: "7", ...more }, {});
  const buy = () => s.result(page("https://deal.kr/order/order_result.html", done), { sessionKey: "agent:main:subagent:1", runId: "r" });
  await hear("chat"); await buy(); assert.equal(s.ordered[0].session + s.ordered[0].sender, "chat7");
  const t = setup(); s.shop = t.shop; await hear("a"); await hear("b"); await t.result(page("https://deal.kr/order/order_result.html", done), { sessionKey: "agent:main:subagent:1", runId: "r" });
  assert.equal(t.ordered.length, 0, "with two chats it is not clear whom to ask"); assert.deepEqual(t.stages(), ["ordered"]);
  const g = setup(); await g.shop.onMessage({ content: "사 줘", sessionKey: "chat", isGroup: true }, {}); await g.result(page("https://deal.kr/order/order_result.html", done));
  assert.equal(g.ordered.length, 0, "a group is never asked");
});
test("OpenClaw 2026.6 hands over results without the chat, and a paused page as if it were read", async () => {
  const s = setup({ "deal.kr": "new_domain" }), call = (toolCallId, url) => s.shop.onOpen({ ...open(url), toolCallId }, { sessionKey: "chat", runId: toolCallId, trigger: "user", toolCallId });
  const stop = await call("c1", "https://deal.kr/product/1");
  assert.equal(await s.result({ ...page("https://deal.kr/product/1", stop.blockReason), toolCallId: "c1" }, { runtime: "openclaw" }), undefined);
  await call("c2", "https://deal.kr/product/1"); await s.result({ ...page("https://deal.kr/product/1", "장바구니"), toolCallId: "c2" }, { runtime: "openclaw" });
  await call("c3", "https://deal.kr/order/orderform.html"); await s.result({ ...page("https://deal.kr/order/orderform.html", pay), toolCallId: "c3" }, { runtime: "openclaw" });
  await s.result({ ...page("https://deal.kr/order/order_result.html", done), toolCallId: "c3" }, { runtime: "openclaw" });
  assert.deepEqual(s.stages(), ["opened paused", "opened continued", "checkout", "ordered"]); assert.equal(s.ordered[0].session, "chat");
});
test("nothing outside the plugin is changed, or OpenClaw warns about it while installing", () => {
  for (const f of ["index.js", "check.js", "party.js", "steps.js", "orders.js"]) assert.doesNotMatch(readFileSync(new URL("../" + f, import.meta.url), "utf8"), /globalThis|\bprocess\.|\bglobal\./, f);
});
test("two copies of the plugin act as one", async () => {
  const kept = memory(), flags = memory(), shared = { shops: {}, orders: {} }, events = [];
  const copy = () => createShopCheck({ record: true, memory: shared.shops, orders: createOrders({ kept: () => kept, flags: () => flags, send: async () => "saved", memory: shared.orders }), fetcher: async (url, init) => { if (init?.body) events.push(...JSON.parse(init.body).events.map(e => e.stage + (e.choice ?? ""))); return Response.json({ code: "listed", check_id: id("listed") }); } });
  const [a, b] = [copy(), copy()], ctx = (runId, toolCallId) => ({ sessionKey: "chat", runId, toolCallId, trigger: "user" });
  await a.onMessage({ content: "사 줘", sessionKey: "chat", senderId: "7" }, {}); await a.onReply({ kind: "final", sessionKey: "chat", payload: { text: "네" } }, {});
  assert.equal((await a.onOpen(open("https://deal.kr/product/1"), ctx("r1", "c1"))).block, true); assert.equal(await a.onOpen(open("https://deal.kr/product/1"), ctx("r2", "c2")), undefined);
  for (const [i, p] of [page("https://deal.kr/product/1", "장바구니"), page("https://deal.kr/order/orderform.html", pay), page("https://deal.kr/order/order_result.html", done)].entries()) { await a.onOpen({ toolName: "browser", params: { action: "snapshot" } }, ctx("r2", "d" + i)); await b.onResult({ ...p, toolCallId: "d" + i }, { runtime: "openclaw" }); }
  assert.deepEqual(events, ["openedpaused", "openedcontinued", "checkout", "ordered"]);
  assert.equal(shared.orders.list.size, 1); assert.deepEqual([...shared.orders.list.values()].map(o => o.session + o.sender), ["chat7"]);
});
test("a check number of the wrong shape is not used", async () => {
  const s = setup({}, { fetcher: async () => Response.json({ code: "listed", check_id: "bad id <x>" }) });
  await s.result(page("https://deal.kr/order/orderform.html", pay)); assert.equal(s.events.length, 0);
});
test("store addresses survive the trip to the service and back", () => {
  for (const url of ["https://smartstore.naver.com/abc/products/1", "https://brand.naver.com/abc", "https://minishop.gmarket.co.kr/abc", "https://www.gmarket.co.kr/n/minishop/abc", "https://stores.auction.co.kr/abc", "https://shop.11st.co.kr/stores/abc", "https://store.kakao.com/abc", "https://shop.coupang.com/A00012345", "https://www.lotteon.com/p/display/seller/sellerShop/LO10012345", "https://www.idus.com/v2/artist/0f8fad5b-d9cb-469f-a165-70867728950e/product", "https://booking.naver.com/booking/3/bizes/12345/items/1", "https://nol.yanolja.com/stay/domestic/123", "https://www.yeogi.com/domestic-accommodations/123", "https://www.booking.com/hotel/kr/some-inn.ko.html?x=1", "https://www.agoda.com/ko-kr/some-inn/hotel/seoul-kr.html", "https://www.ebay.com/str/abc", "https://www.etsy.com/shop/abc", "https://www.aliexpress.com/store/1234", "https://www.walmart.com/seller/1234", "https://www.amazon.com/s?me=A1B2C3D4E5F6G7"]) {
    const key = store(url); assert.ok(key, url); assert.equal(store(storeUrl(key)), key, url);
  }
  assert.deepEqual(shopLinks("https://smartstore.naver.com/abc https://smartstore.naver.com/abc/products/2", "추천"), ["smartstore.naver.com/abc"]);
});
