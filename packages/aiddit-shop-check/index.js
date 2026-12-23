import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { createShopCheck, installAge, tools } from "./check.js";
import { createOrders } from "./orders.js";

const memory = globalThis[Symbol.for("aiddit-shop-check")] ??= { shops: {}, orders: {} };
const service = "https://aiddit-shop.prompt-battle.workers.dev/v1/";
export default definePluginEntry({
  id: "aiddit-shop-check",
  name: "Shop Check",
  description: "Checks shop addresses by itself whenever the agent finds, recommends or opens one",
  register(api) {
    const on = api.pluginConfig ?? {}, record = on.record !== false, ask = record && on.ask !== false, open = {};
    const log = text => api.logger.info("[aiddit-shop-check] " + text);
    // Kept by OpenClaw on this computer. Before 2026.11 only the first version of this store exists.
    const kept = (namespace, options) => {
      const state = api.runtime.state;
      return open[namespace] ??= (state.openKeyedStoreV2 ?? state.openKeyedStore).call(state, { namespace, ...options });
    };
    const flags = () => kept("use", { maxEntries: 5 });
    const orders = ask ? createOrders({
      log,
      memory: memory.orders,
      flags,
      kept: () => kept("orders", { maxEntries: 200, defaultTtlMs: 120 * 86400000 }),
      // Runs only after the person answered. The result says whether it was really stored.
      send: async answer => {
        try {
          const res = await fetch(service + "outcome", { method: "POST", redirect: "error", signal: AbortSignal.timeout(6000), headers: { "content-type": "application/json" }, body: JSON.stringify({ ...answer, src: "openclaw-ask" }) });
          return res.ok && (await res.json()).recorded === true ? "saved" : "";
        } catch { return ""; }
      }
    }) : undefined;
    const age = on.count === false ? undefined : installAge({ lookup: key => flags().lookup(key), register: (key, value) => flags().register(key, value) });
    const shop = createShopCheck({ service, age, language: on.language, record, orders, log, memory: memory.shops });
    if (on.search !== false) api.registerAgentToolResultMiddleware(shop.onResult, { runtimes: ["openclaw", "codex"], matcher: tools });
    if (on.reply !== false) api.on("reply_payload_sending", shop.onReply, { timeoutMs: 6000 });
    if (ask) api.on("before_dispatch", shop.onMessage, { timeoutMs: 8000 });
    api.on("before_tool_call", shop.onOpen, { matcher: ["browser"], priority: 50 });
    log(record ? "Stores shop address, step and result without saying who asked. Turn off with record: false" : "Recording is off");
  }
});
