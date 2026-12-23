import test from "node:test";
import assert from "node:assert/strict";
import { step, amountBand, payHost } from "../steps.js";
import { screens } from "./screens.js";
test("checkout and order screens are told apart from ordinary ones", () => {
  const wrong = screens.filter(([want, , url, text, after]) => step(url, text, !!after) !== want).map(([want, name, url, text, after]) => name + ": " + (want || "none") + " → " + (step(url, text, !!after) || "none"));
  assert.deepEqual(wrong, []);
  assert.ok(screens.filter(s => s[0]).length >= 30 && screens.filter(s => !s[0]).length >= 10);
});
test("an address alone counts as checkout only when there is no text to read", () => {
  assert.equal(step("https://a.shop/checkouts/cn/x", "", false), "checkout");
  assert.equal(step("https://a.shop/checkout/cart", "", false), "");
  assert.equal(step("https://a.shop/thank-you", "", true), "");
  assert.equal(step("not a url", "주문이 완료되었습니다", true), "");
});
test("only an amount band leaves the text, never the amount", () => {
  for (const [text, band] of [["최종 결제 금액 9,900원", 1], ["결제금액 56,000원", 3], ["총 결제금액 180,000원", 3], ["총 주문금액 21,000원", 2], ["총 결제금액 1,250,000원", 5], ["Subtotal $5.00 Total $18.00", 2], ["Order Total: $250.00", 4], ["Gesamtsumme 495,95 €", 4], ["合計 ￥5,940", 3], ["Total 3 items", 0], ["", 0], ["Grand total €1.299,00", 5]]) assert.equal(amountBand(text), band, text);
});
test("payment company pages are not shops", () => {
  for (const h of ["mobile.inicis.com", "pay.kcp.co.kr", "checkout.stripe.com", "www.paypal.com", "online-pay.kakao.com", "order.pay.naver.com", "pay.toss.im"]) assert.equal(payHost(h), true, h);
  for (const h of ["stripe.com.shop.kr", "mypaypal.com", "a.shop", "toss-shoes.kr"]) assert.equal(payHost(h), false, h);
});
