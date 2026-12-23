import { definePluginEntry } from "openclaw/plugin-sdk/plugin-entry";
import { createShopCheck } from "./check.js";

export default definePluginEntry({
  id: "korean-shop-check",
  name: "Korean Shop Check",
  description: "Checks a Korean shop's address against its public seller filing before the agent opens it",
  register(api) {
    api.on("before_tool_call", createShopCheck({ log: text => api.logger.info("[korean-shop-check] " + text) }), { matcher: ["browser"], priority: 50 });
  }
});
