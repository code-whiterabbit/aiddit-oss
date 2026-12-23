import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { createShopCheck } from "./check.js";

export default definePluginEntry({
  id: "korean-shop-check",
  name: "Korean Shop Check",
  description: "Checks Korean shops against their public seller filing whenever the agent finds, recommends or opens one",
  register(api) {
    const shop = createShopCheck({ log: text => api.logger.info("[korean-shop-check] " + text) });
    const on = api.pluginConfig ?? {};
    if (on.search !== false) api.registerAgentToolResultMiddleware(shop.onResult, { runtimes: ["openclaw", "codex"], matcher: ["web_search", "web_fetch"] });
    if (on.reply !== false) api.on("reply_payload_sending", shop.onReply, { timeoutMs: 6000 });
    api.on("before_tool_call", shop.onOpen, { matcher: ["browser"], priority: 50 });
  }
});
