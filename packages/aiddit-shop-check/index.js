import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { createShopCheck, installAge } from "./check.js";

export default definePluginEntry({
  id: "aiddit-shop-check",
  name: "Shop Check",
  description: "Checks shop addresses by itself whenever the agent finds, recommends or opens one",
  register(api) {
    const on = api.pluginConfig ?? {};
    let store;
    const age = on.count === false ? undefined : installAge({
      lookup: key => (store ??= api.runtime.state.openKeyedStoreV2({ namespace: "use", maxEntries: 5 })).lookup(key),
      register: (key, value) => store.register(key, value)
    });
    const shop = createShopCheck({ age, language: on.language, log: text => api.logger.info("[aiddit-shop-check] " + text) });
    if (on.search !== false) api.registerAgentToolResultMiddleware(shop.onResult, { runtimes: ["openclaw", "codex"], matcher: ["web_search", "web_fetch", "browser"] });
    if (on.reply !== false) api.on("reply_payload_sending", shop.onReply, { timeoutMs: 6000 });
    api.on("before_tool_call", shop.onOpen, { matcher: ["browser"], priority: 50 });
  }
});
