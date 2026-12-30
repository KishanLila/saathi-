import type { AppSettings, ChatMessage } from "../types";
import { readError, readSse } from "../lib/sse";
import { parseJsonArgs, type ChatRequest, type ProviderTurn } from "./types";

function endpoint(settings: AppSettings): { url: string; key: string; model: string } {
  if (settings.provider === "groq") {
    return { url: "https://api.groq.com/openai/v1/chat/completions", key: settings.keys.groq.trim(), model: settings.customModel.trim() || settings.models.groq };
  }
  if (settings.provider === "xai") {
    return { url: "https://api.x.ai/v1/chat/completions", key: settings.keys.xai.trim(), model: settings.customModel.trim() || settings.models.xai };
  }
  const base = (settings.localMode === "lmstudio" ? settings.lmstudioUrl : settings.ollamaUrl).replace(/\/$/, "");
  return { url: `${base}/chat/completions`, key: "local", model: settings.localEndpointModel || settings.customModel || "local-model" };
}

function toMessages(system: string, messages: ChatMessage[]) {
  const out: Record<string, unknown>[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (m.role !== "user" && m.role !== "assistant") continue;
    if (m.role === "assistant" && m.providerMessages?.length) {
      out.push(...m.providerMessages);
      if (m.content && m.providerMessages[m.providerMessages.length - 1]?.content !== m.content) {
        out.push({ role: "assistant", content: m.content });
      }
      continue;
    }
    if (m.role === "assistant" && m.providerToolCalls?.length) {
      out.push({ role: "assistant", content: null, tool_calls: m.providerToolCalls });
      m.providerToolCalls.forEach((call, index) => {
        out.push({ role: "tool", tool_call_id: String(call.id || ""), content: m.tools?.[index]?.result || "" });
      });
      if (m.content) out.push({ role: "assistant", content: m.content });
      continue;
    }
    if (m.images?.length) {
      out.push({
        role: m.role,
        content: [{ type: "text", text: m.content || "" }, ...m.images.map((img) => ({ type: "image_url", image_url: { url: img.dataUrl } }))],
      });
    } else {
      out.push({ role: m.role, content: m.content });
    }
  }
  return out;
}

export async function openaiChat(settings: AppSettings, req: ChatRequest): Promise<ProviderTurn> {
  const { url, key, model } = endpoint(settings);
  if (settings.provider !== "local" && !key) throw new Error(`Paste your ${settings.provider === "groq" ? "Groq" : "cloud"} API key in Settings.`);
  const body: Record<string, unknown> = {
    model,
    messages: toMessages(req.system, req.messages),
    stream: Boolean(req.stream && !req.tools.length),
  };
  if (req.tools.length) {
    body.tools = req.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } }));
    body.stream = false;
  }
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify(body),
    signal: req.handlers?.signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  if (body.stream) {
    let text = "";
    for await (const data of readSse(res)) {
      if (data === "[DONE]") break;
      const json = JSON.parse(data) as { choices?: { delta?: { content?: string } }[] };
      const chunk = json.choices?.[0]?.delta?.content || "";
      if (chunk) {
        text += chunk;
        req.handlers?.onText(chunk);
      }
    }
    return { text, toolCalls: [] };
  }
  return readOpenaiTurn(await res.json());
}

export async function openaiFollowup(
  settings: AppSettings,
  req: ChatRequest,
  assistantText: string,
  calls: ProviderTurn["toolCalls"],
  results: string[],
): Promise<ProviderTurn> {
  const { url, key, model } = endpoint(settings);
  const history = toMessages(req.system, req.messages);
  const messages = req.openaiMessages?.length ? [...req.openaiMessages] : [...history];
  messages.push({
    role: "assistant",
    content: assistantText || null,
    tool_calls: calls.map((c) => c.raw || { id: c.id, type: "function", function: { name: c.name, arguments: JSON.stringify(c.args) } }),
  });
  calls.forEach((c, i) => {
    messages.push({ role: "tool", tool_call_id: c.id, content: results[i] });
  });
  req.openaiMessages = messages;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      messages,
      tools: req.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.parameters } })),
    }),
    signal: req.handlers?.signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  const turn = readOpenaiTurn(await res.json());
  const extras = (req.openaiMessages || messages).slice(history.length);
  if (turn.text) extras.push({ role: "assistant", content: turn.text });
  turn.providerMessages = extras;
  return turn;
}

function readOpenaiTurn(json: {
  choices?: { message?: { content?: string; tool_calls?: { id: string; function?: { name: string; arguments: string }; extra_content?: unknown }[] } }[];
}): ProviderTurn {
  const message = json.choices?.[0]?.message;
  const rawToolCalls = (message?.tool_calls || []) as unknown as Record<string, unknown>[];
  return {
    text: message?.content || "",
    rawToolCalls,
    toolCalls: (message?.tool_calls || []).map((c) => ({
      id: c.id,
      name: c.function?.name || "",
      args: parseJsonArgs(c.function?.arguments || "{}"),
      raw: c as unknown as Record<string, unknown>,
    })),
  };
}

export async function listLocalModels(baseUrl: string): Promise<string[]> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/models`);
  if (!res.ok) throw new Error(`Could not list models (${res.status}). Is the local server running, and is CORS allowed?`);
  const json = (await res.json()) as { data?: { id: string }[] };
  return (json.data || []).map((m) => m.id);
}
