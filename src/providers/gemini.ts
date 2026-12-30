import type { AppSettings, ChatMessage } from "../types";
import { readError, readSse } from "../lib/sse";
import { dataUrlToBase64, type ChatRequest, type ProviderTurn } from "./types";

function contentsFrom(messages: ChatMessage[]) {
  return messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .map((m) => {
      const parts: Record<string, unknown>[] = [];
      if (m.content) parts.push({ text: m.content });
      for (const image of m.images || []) {
        const parsed = dataUrlToBase64(image.dataUrl);
        parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
      }
      return { role: m.role === "assistant" ? "model" : "user", parts };
    });
}

export async function geminiChat(settings: AppSettings, model: string, req: ChatRequest): Promise<ProviderTurn> {
  const key = settings.keys.gemini.trim();
  if (!key) throw new Error("Paste your Gemini API key in Settings.");
  const tools: Record<string, unknown>[] = [];
  if (req.tools.length) {
    tools.push({
      functionDeclarations: req.tools.map((t) => ({
        name: t.name,
        description: t.description,
        parameters: t.parameters,
      })),
    });
  }
  if (settings.geminiSearch) tools.push({ googleSearch: {} });

  const body = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents: contentsFrom(req.messages),
    tools: tools.length ? tools : undefined,
  };

  if (!req.stream || req.tools.length) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
      signal: req.handlers?.signal,
    });
    if (!res.ok) throw new Error(await readError(res));
    return readGeminiTurn(await res.json());
  }

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: req.handlers?.signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  let text = "";
  const sources: { title: string; url: string }[] = [];
  for await (const data of readSse(res)) {
    if (data === "[DONE]") continue;
    const json = JSON.parse(data) as GeminiResponse;
    const turn = readGeminiTurn(json);
    if (turn.text) {
      text += turn.text;
      req.handlers?.onText(turn.text);
    }
    if (turn.sources?.length) sources.push(...turn.sources);
  }
  if (sources.length) req.handlers?.onSources?.(sources);
  return { text, toolCalls: [], sources };
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }[] };
    groundingMetadata?: { groundingChunks?: { web?: { title?: string; uri?: string } }[] };
  }[];
}

function readGeminiTurn(json: GeminiResponse): ProviderTurn {
  const parts = json.candidates?.[0]?.content?.parts || [];
  const text = parts.map((p) => p.text || "").join("");
  const toolCalls = parts
    .filter((p) => p.functionCall)
    .map((p, i) => ({ id: `g${i}`, name: p.functionCall!.name, args: p.functionCall!.args || {} }));
  const sources = (json.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
    .map((c) => ({ title: c.web?.title || c.web?.uri || "Source", url: c.web?.uri || "" }))
    .filter((s) => s.url);
  return { text, toolCalls, sources };
}

export async function geminiFollowup(settings: AppSettings, model: string, req: ChatRequest, calls: ProviderTurn["toolCalls"], results: string[]): Promise<ProviderTurn> {
  const key = settings.keys.gemini.trim();
  const contents = contentsFrom(req.messages);
  contents.push({
    role: "model",
    parts: calls.map((c) => ({ functionCall: { name: c.name, args: c.args } })),
  });
  contents.push({
    role: "user",
    parts: calls.map((c, i) => ({ functionResponse: { name: c.name, response: { result: results[i] } } })),
  });
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: req.system }] },
      contents,
      tools: req.tools.length
        ? [{ functionDeclarations: req.tools.map((t) => ({ name: t.name, description: t.description, parameters: t.parameters })) }]
        : undefined,
    }),
    signal: req.handlers?.signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  return readGeminiTurn(await res.json());
}
