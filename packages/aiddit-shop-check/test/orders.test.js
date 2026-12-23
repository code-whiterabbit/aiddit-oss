import test from "node:test";
import assert from "node:assert/strict";
import { answerOf, createOrders } from "../orders.js";

const day = 86400000;
export const memory = () => { const m = new Map(); return { m, register: async (k, v) => { m.set(k, structuredClone(v)); }, lookup: async k => m.get(k), delete: async k => m.delete(k), entries: async () => [...m].map(([key, value]) => ({ key, value })) }; };
function setup(sent = "saved") {
  const s = { at: 100 * day, kept: memory(), flags: memory(), out: [], result: sent };
  s.make = () => createOrders({ kept: () => s.kept, flags: () => s.flags, now: () => s.at, send: async o => { s.out.push(o); return s.result; } });
  s.orders = s.make();
  s.buy = (key = "shop.kr", more = {}) => s.orders.add({ session: "s", sender: "4242", key, label: key, id: "check." + key, band: 3, kind: "shop", ...more });
  return s;
}
test("a purchase is asked about once, a week later, in the same chat and to the same person", async () => {
  const s = setup();
  await s.buy();
  assert.equal(await s.orders.question("s", "4242", true), "");
  s.at += 7 * day;
  assert.equal(await s.orders.question("other", "4242", true), "");
  assert.equal(await s.orders.question("s", "9999", true), "", "another person in a shared chat is not asked");
  const q = await s.orders.question("s", "4242", true);
  assert.match(q, /`shop\.kr`[^]*받음[^]*못 받음[^]*문제 있음[^]*아직[^]*안 샀음[^]*이름 없이[^]*묻지 않기/);
  assert.equal(await s.orders.question("s", "4242", true), "", "not repeated");
  assert.match((await s.orders.answer("s", "4242", "받음")).text, /감사합니다/);
  assert.deepEqual(s.out, [{ check_id: "check.shop.kr", outcome: "delivered", amount: 3, waited: 7, kind: "shop" }]);
  assert.equal(s.kept.m.size, 0, "nothing stays on this computer after the answer");
  assert.equal(await s.orders.answer("s", "4242", "받음"), undefined);
});
test("bookings are asked after two weeks, in English when the chat is in English", async () => {
  const s = setup();
  await s.buy("inn.kr", { kind: "booking" });
  s.at += 13 * day; assert.equal(await s.orders.question("s", "4242", false), "");
  s.at += day; assert.match(await s.orders.question("s", "4242", false), /`inn\.kr`[^]*received[^]*not received[^]*problem[^]*don't ask/i);
});
test("only a clear answer in the next three messages is taken, everything else goes to the agent", async () => {
  for (const text of ["2", "네", "ok", "yes", "못 받은 메일 찾아줘", "아직도 비싸? 다른 곳 찾아줘", "운동화 추천해줘", ""]) {
    const s = setup(); await s.buy(); s.at += 7 * day; await s.orders.question("s", "4242", true);
    assert.equal(await s.orders.answer("s", "4242", text), undefined, text);
    for (let i = 0; i < 2; i++) assert.equal(await s.orders.answer("s", "4242", "다른 이야기"), undefined);
    assert.equal(await s.orders.answer("s", "4242", "받음"), undefined, "the fourth message is for the agent");
    assert.equal(s.out.length, 0);
    s.at += 30 * day; assert.equal(await s.orders.question("s", "4242", true), "", "an unanswered question is not repeated");
  }
  const chat = setup(); await chat.buy(); chat.at += 7 * day; await chat.orders.question("s", "4242", true);
  await chat.orders.answer("s", "4242", "고마워");
  assert.equal(await chat.orders.answer("s", "4242", "아직"), undefined, "words people use for anything count only right after the question");
  assert.ok((await chat.orders.answer("s", "4242", "잘 받았어요")).text);
  const late = setup(); await late.buy(); late.at += 7 * day; await late.orders.question("s", "4242", true);
  late.at += 25 * 3600000; assert.equal(await late.orders.answer("s", "4242", "받음"), undefined);
});
test("the usual ways to say it are understood", () => {
  for (const [text, want] of [["받음", "delivered"], ["잘 받았어요!", "delivered"], ["네, 받았습니다.", "delivered"], ["도착했어요", "delivered"], ["received", "delivered"], ["It arrived.", "delivered"], ["못 받음", "not_delivered"], ["안 왔어요", "not_delivered"], ["못 받았어요 ㅠㅠ", "not_delivered"], ["Not received", "not_delivered"], ["never arrived", "not_delivered"],
    ["문제 있음", "problem"], ["문제 있었어요", "problem"], ["There was a problem", "problem"], ["아직", "later"], ["아직 안 왔어요", "later"], ["아직이요", "later"], ["not yet", "later"], ["안 샀음", "not_bought"], ["주문 안 했어요", "not_bought"], ["취소했어요", "not_bought"], ["I didn't buy it", "not_bought"], ["묻지 않기", "never"], ["묻지 마세요", "never"], ["Don't ask again", "never"], ["don’t ask", "never"],
    ["1", null], ["네", null], ["got it", null], ["받음이라고 써줘", null]]) assert.equal(answerOf(text), want, text);
});
test("asked not to ask, it never asks again and forgets every order, also after a restart", async () => {
  const s = setup(); await s.buy(); await s.buy("two.kr"); s.at += 7 * day;
  await s.orders.question("s", "4242", true);
  assert.match((await s.orders.answer("s", "4242", "묻지 않기")).text, /다시 묻지 않/);
  assert.equal(s.kept.m.size, 0);
  const again = s.make(); s.orders = again;
  await s.buy("three.kr"); s.at += 30 * day;
  assert.equal(s.kept.m.size, 0); assert.equal(await again.question("s", "4242", true), ""); assert.equal(s.out.length, 0);
});
test("not yet asks one more time after two weeks, then stops", async () => {
  const s = setup(); await s.buy(); s.at += 7 * day; await s.orders.question("s", "4242", true);
  assert.ok((await s.orders.answer("s", "4242", "아직")).text);
  s.at += 13 * day; assert.equal(await s.orders.question("s", "4242", true), "");
  s.at += day; assert.ok(await s.orders.question("s", "4242", true));
  await s.orders.answer("s", "4242", "아직"); assert.equal(s.kept.m.size, 0); assert.equal(s.out.length, 0);
});
test("one question at a time, the same order page counts once, and a restart loses nothing", async () => {
  const s = setup(); await s.buy(); await s.buy(); await s.buy("two.kr"); assert.equal(s.kept.m.size, 2);
  s.orders = s.make(); s.at += 7 * day;
  assert.ok(await s.orders.question("s", "4242", true)); assert.equal(await s.orders.question("s", "4242", true), "");
  s.orders = s.make(); assert.ok((await s.orders.answer("s", "4242", "받음")).text);
  assert.ok(await s.orders.question("s", "4242", true));
});
test("a failed save is told honestly and asked again later", async () => {
  const s = setup(""); await s.buy(); s.at += 7 * day; await s.orders.question("s", "4242", true);
  assert.match((await s.orders.answer("s", "4242", "받음")).text, /저장하지 못했습니다/);
  assert.equal(s.kept.m.size, 1); s.at += day + 1; s.result = "saved";
  assert.ok(await s.orders.question("s", "4242", true));
});
test("a broken store never breaks the chat", async () => {
  const bad = () => { throw Error("no store"); };
  const said = [], o = createOrders({ kept: bad, flags: bad, send: async () => "saved", log: t => said.push(t) });
  await o.add({ session: "s", key: "shop.kr", id: "x" });
  assert.equal(await o.question("s", "", true), ""); assert.equal(await o.answer("s", "", "받음"), undefined);
  assert.deepEqual(said, ["cannot keep orders here, so no question will be asked: no store"], "said once in the log");
});
