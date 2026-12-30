import type { ChatRequest, ProviderTurn } from "./types";

export async function demoChat(req: ChatRequest): Promise<ProviderTurn> {
  const last = [...req.messages].reverse().find((m) => m.role === "user")?.content || "";
  if (req.tools.some((t) => t.name === "weather_now") && /weather|mausam|temperature/i.test(last)) {
    return { text: "", toolCalls: [{ id: "demo1", name: "weather_now", args: { place: "Delhi" } }] };
  }
  if (req.tools.some((t) => t.name === "web_search") && /search|news|who won/i.test(last)) {
    return { text: "", toolCalls: [{ id: "demo2", name: "web_search", args: { query: last } }] };
  }
  const reply = [
    "Demo mode is on, so this reply is local and does not call a paid API.",
    "",
    "You asked:",
    last || "(empty)",
    "",
    "To talk to a real model, open Settings and paste a Gemini or Groq key, or download a local model.",
    "You can also @mention Nova, Mailo, Tika, Scout, Bolt, or Pixel.",
  ].join("\n");
  if (req.stream && req.handlers) {
    for (const word of reply.split(/(\s+)/)) {
      req.handlers.onText(word);
      await new Promise((r) => setTimeout(r, 12));
    }
  }
  return { text: reply, toolCalls: [] };
}
