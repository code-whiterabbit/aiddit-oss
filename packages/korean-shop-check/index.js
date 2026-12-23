import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { createShopCheck, installAge, tools } from "./check.js";

export default definePluginEntry({
  id: "korean-shop-check",
  name: "Korean Shop Check",
  description: "Checks shop addresses by itself whenever the agent finds, recommends or opens one",
  register(api) {
    const on = api.pluginConfig ?? {};
    let store;
    const age = on.count === false ? undefined : installAge({
      lookup: key => {
        // OpenClaw before 2026.11 has only the first version of this store.
        const state = api.runtime.state, open = state.openKeyedStoreV2 ?? state.openKeyedStore;
        return (store ??= open.call(state, { namespace: "use", maxEntries: 5 })).lookup(key);
      },
      register: (key, value) => store.register(key, value)
    });
    const shop = createShopCheck({ age, language: on.language, log: text => api.logger.info("[korean-shop-check] " + text) });
    if (on.search !== false) api.registerAgentToolResultMiddleware(shop.onResult, { runtimes: ["openclaw", "codex"], matcher: tools });
    if (on.reply !== false) api.on("reply_payload_sending", shop.onReply, { timeoutMs: 6000 });
    api.on("before_tool_call", shop.onOpen, { matcher: ["browser"], priority: 50 });
  }
});
