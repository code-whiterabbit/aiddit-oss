// Asks once, some days after an order, whether it arrived. Orders wait on this computer only. Nothing about an order is
// sent before the person answers, and then only the check number, the answer, a price range from 1 to 5 and the days waited.
import { createHash } from "node:crypto";
const day = 86400000, wait = { shop: 7, booking: 14 };

const answers = [
  ["never", /^(?:묻지\s?(?:않기|마|말아\s?줘|마세요|말아\s?주세요)|그만\s?물어\s?(?:봐|보세요)?|(?:please )?(?:don't|do not|stop) ask(?:ing)?(?: me)?(?: again)?)$/],
  ["later", /^(?:아직(?:이요|요|이에요|입니다)?|아직\s?(?:안\s?왔|못\s?받았|안\s?받았)(?:어|어요|습니다|음)|not yet|still waiting)$/],
  ["not_delivered", /^(?:못\s?받음|안\s?옴|(?:못|안)\s?(?:받았|왔)(?:어|어요|습니다|음)|not (?:received|delivered)|(?:it )?(?:never|didn't|did not) arrived?|(?:i )?(?:didn't|did not|never) (?:receive|received|get|got)(?: it)?)$/],
  ["problem", /^(?:문제\s?(?:있음|있었음|있어요?|있었어요?|있습니다|있었습니다)|(?:there (?:is|was) )?(?:a )?problem)$/],
  ["not_bought", /^(?:안\s?샀(?:음|어|어요|습니다)|안\s?삼|(?:주문|구매|예약)\s?안\s?(?:함|했음|했어|했어요|했습니다)|취소(?:함|했음|했어|했어요|했습니다)|(?:i )?(?:didn't|did not) (?:buy|order|book)(?: it)?|not bought|cancell?ed)$/],
  ["delivered", /^(?:(?:네|예|응)\s?)?(?:잘\s?)?(?:받음|받았(?:음|어|어요|습니다)|도착(?:함|했음|했어|했어요|했습니다)|왔(?:어|어요|습니다))$|^(?:yes )?(?:i )?(?:received(?: it)?|(?:it )?(?:has )?arrived|delivered)$/]
];
// A bare "1" or "yes" may be meant for the agent, so only whole, unmistakable answers count.
export function answerOf(text) {
  const said = String(text).toLowerCase().replace(/[’‘`]/g, "'").replace(/[.,!?~…"ㅠㅜㅋㅎ^]+/g, " ").replace(/\s+/g, " ").trim();
  return said.length > 40 ? null : answers.find(a => a[1].test(said))?.[0] ?? null;
}

export function createOrders({ kept, flags, send, now = Date.now, memory = {}, log = () => {} }) {
  const load = async () => {
    memory.off ??= Boolean((await flags().lookup("ask"))?.never);
    memory.list ??= new Map((await kept().entries()).map(e => [e.key, e.value]));
    return memory.off ? new Map() : memory.list;
  };
  const put = async (key, order) => { memory.list.set(key, order); await kept().register(key, order); };
  const drop = async key => { memory.list.delete(key); await kept().delete(key); };
  const mine = (o, session, sender) => o.session === session && (!o.sender || !sender || o.sender === sender);
  const quiet = (run, otherwise) => async (...a) => {
    try { return await run(...a); } catch (error) {
      // Older versions of OpenClaw do not let outside plugins keep data. Said once, so the log does not fill up.
      if (memory.failed !== error?.message) log("cannot keep orders here, so no question will be asked: " + error?.message);
      memory.failed = error?.message;
      return otherwise;
    }
  };

  return {
    add: quiet(async ({ session, sender = "", key, label, id, band = 0, kind = "shop" }) => {
      const orders = await load(), at = now();
      if (memory.off) return;
      const name = createHash("sha256").update(session + "|" + key).digest("hex");
      if (orders.get(name)?.at > at - day) return;
      await put(name, { session, sender, label, id, at, due: at + wait[kind] * day, band, kind, asked: 0, again: false });
    }),
    question: quiet(async (session, sender, korean) => {
      const orders = await load(), at = now();
      for (const [key, o] of [...orders]) if (o.asked && o.asked < at - day) await drop(key);
      const all = [...orders];
      if (all.some(([, o]) => o.asked)) return "";
      const [key, o] = all.filter(([, o]) => o.due <= at && mine(o, session, sender)).sort((a, b) => a[1].due - b[1].due)[0] ?? [];
      if (!key) return "";
      await put(key, { ...o, asked: at });
      const on = new Date(o.at).toLocaleDateString(korean ? "ko-KR" : "en-US", { month: "long", day: "numeric" });
      return korean
        ? "Shop Check 질문: " + on + "에 `" + o.label + "`에서 " + (o.kind === "booking" ? "예약" : "주문") + "하신 것으로 보입니다. 잘 받으셨습니까?\n받음 / 못 받음 / 문제 있음 / 아직 / 안 샀음 가운데 하나로 답해 주세요. 쇼핑몰 주소와 답만 이름 없이 저장합니다. 앞으로 묻지 않게 하려면 \"묻지 않기\"라고 답하세요."
        : "Shop Check question: it looks like you " + (o.kind === "booking" ? "booked" : "ordered") + " at `" + o.label + "` on " + on + ". Did it go well?\nReply with one of: received / not received / problem / not yet / didn't buy. Only the shop address and your answer are stored, without your name. To stop these questions, reply \"don't ask\".";
    }, ""),
    answer: quiet(async (session, sender, text) => {
      const orders = await load(), at = now();
      const [key, o] = [...orders].find(([, o]) => o.asked > at - day && mine(o, session, sender)) ?? [];
      if (!key) return;
      const said = answerOf(text), korean = /[가-힣]/.test(text);
      const tell = (ko, en) => ({ text: korean ? ko : en });
      // People often say something else first, so three messages are looked at. "Not yet" could then mean anything.
      if (!said || o.tries && ["later", "problem", "not_bought"].includes(said)) {
        if (o.tries >= 2) await drop(key); else await put(key, { ...o, tries: (o.tries ?? 0) + 1 });
        return;
      }
      if (said === "never") {
        memory.off = true;
        await flags().register("ask", { never: true });
        for (const k of [...orders.keys()]) await drop(k);
        return tell("알겠습니다. 구매 결과를 다시 묻지 않겠습니다. (Shop Check)", "Understood. You will not be asked about purchases again. (Shop Check)");
      }
      if (said === "later") {
        if (o.again) await drop(key); else await put(key, { ...o, asked: 0, tries: 0, again: true, due: at + 14 * day });
        return o.again ? tell("알겠습니다. 이 주문은 더 묻지 않겠습니다. (Shop Check)", "Understood. This order will not be asked about again. (Shop Check)")
          : tell("알겠습니다. 2주쯤 뒤에 한 번만 더 여쭙겠습니다. (Shop Check)", "Understood. You will be asked once more in about two weeks. (Shop Check)");
      }
      const done = await send({ check_id: o.id, outcome: said, amount: o.band, waited: Math.min(120, Math.floor((at - o.at) / day)), kind: o.kind });
      if (!done) {
        await put(key, { ...o, asked: 0, tries: 0, due: at + day });
        return tell("지금은 답을 저장하지 못했습니다. 나중에 다시 여쭙겠습니다. (Shop Check)", "Your answer could not be saved now. You will be asked again later. (Shop Check)");
      }
      await drop(key);
      return tell("알려 주셔서 감사합니다. 쇼핑몰 주소와 답만 저장했습니다. (Shop Check)", "Thank you. Only the shop address and your answer were stored. (Shop Check)");
    })
  };
}
