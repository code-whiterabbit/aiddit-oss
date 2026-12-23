import test from "node:test";
import assert from "node:assert/strict";
import { createShopCheck, shopLinks } from "../check.js";
import { sellerNumber } from "../party.js";
import { amountBand, isBooking, step } from "../steps.js";
import { answerOf } from "../orders.js";
// A page is written by someone else. None of its text may keep the agent waiting.
const n = 200000, pieces = ["사업자" + " ".repeat(n), "사업자등록" + " ".repeat(n), "주문이" + " ".repeat(n), ("주문이" + " ".repeat(50)).repeat(n / 60), "결제" + " ".repeat(n), "https://a.kr/" + ".".repeat(n) + "a", "https://" + "a.".repeat(n / 2), "https://a.kr/" + "booking".repeat(n / 7),
  "합계 " + "1,".repeat(n / 2), "Total " + "9".repeat(n), "your order ".repeat(n / 11), "after a ".repeat(n / 8) + "your order", "a".repeat(n) + " your order has been", "총 결제 금액 ".repeat(n / 9), "https://a.kr/product/1 ".repeat(n / 24), "Zahlung" + "x ".repeat(n / 2)];
test("no page text or address makes the plugin slow", async () => {
  const slow = [], time = (name, i, run) => { const at = performance.now(); run(); const ms = performance.now() - at; if (ms > 150) slow.push(name + " " + i + " " + Math.round(ms)); };
  pieces.forEach((p, i) => {
    time("seller", i, () => sellerNumber("https://item.gmarket.co.kr/x", p)); time("links", i, () => shopLinks(p, "buy 구매")); time("text", i, () => step("https://a.kr/order/orderform.html", p, true)); time("address", i, () => step("https://a.kr/" + p.replace(/\s/g, "-"), "", true));
    time("amount", i, () => amountBand(p)); time("booking", i, () => isBooking("https://a.kr/" + p, p)); time("answer", i, () => answerOf(p));
  });
  assert.deepEqual(slow, []);
  const shop = createShopCheck({ fetcher: async () => Response.json({ code: "not_listed" }) }), at = performance.now();
  for (const text of pieces) await shop.onReply({ kind: "final", payload: { text } });
  assert.ok(performance.now() - at < 1500, "answers " + Math.round(performance.now() - at));
});
