import type { AppSettings, ChatMessage } from "../types";
import { readError, readSse } from "../lib/sse";
import { dataUrlToBase64, type ChatRequest, type ProviderTurn } from "./types";

type GeminiPart = Record<string, unknown>;
type GeminiContent = { role: string; parts: GeminiPart[] };

function signatureOf(part: GeminiPart): string {
  const direct = part.thoughtSignature ?? part.thought_signature;
  return typeof direct === "string" ? direct : "";
}

function contentsFrom(messages: ChatMessage[]): GeminiContent[] {
  const contents: GeminiContent[] = [];
  for (const message of messages) {
    if (message.role !== "user" && message.role !== "assistant") continue;
    if (message.role === "assistant" && message.providerContents?.length) {
      contents.push(...message.providerContents);
      continue;
    }
    const parts: GeminiPart[] = [];
    if (message.content) parts.push({ text: message.content });
    for (const image of message.images || []) {
      const parsed = dataUrlToBase64(image.dataUrl);
      parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.data } });
    }
    if (!parts.length) parts.push({ text: "" });
    contents.push({ role: message.role === "assistant" ? "model" : "user", parts });
  }
  return contents;
}

function mergeParts(existing: GeminiPart[], incoming: GeminiPart[]): GeminiPart[] {
  const next = existing.map((part) => ({ ...part }));
  for (const part of incoming) {
    const signature = signatureOf(part);
    const call = part.functionCall as { name?: string } | undefined;
    if (call?.name) {
      const match = next.find((item) => {
        const current = item.functionCall as { name?: string; args?: unknown } | undefined;
        return Boolean(current && current.name === call.name && JSON.stringify(current.args || {}) === JSON.stringify((part.functionCall as { args?: unknown }).args || {}));
      });
      if (match) {
        if (signature && !signatureOf(match)) {
          match.thoughtSignature = signature;
        }
        continue;
      }
    }
    if (!call && typeof part.text === "string" && part.text === "" && signature) {
      const last = next[next.length - 1];
      if (last && !signatureOf(last)) last.thoughtSignature = signature;
      else next.push({ ...part, thoughtSignature: signature });
      continue;
    }
    next.push({ ...part });
  }
  return next;
}

function turnFromParts(parts: GeminiPart[], sources: { title: string; url: string }[] = []): ProviderTurn {
  const text = parts.map((part) => (typeof part.text === "string" ? part.text : "")).join("");
  const toolCalls = parts
    .filter((part) => part.functionCall && typeof part.functionCall === "object")
    .map((part, index) => {
      const call = part.functionCall as { id?: string; name?: string; args?: Record<string, unknown> };
      return { id: call.id || `g${index}`, name: call.name || "", args: call.args || {} };
    });
  return { text, toolCalls, sources, rawParts: parts };
}

async function postGemini(model: string, key: string, body: unknown, signal?: AbortSignal): Promise<Response> {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  return res;
}

function requestBody(req: ChatRequest, contents: GeminiContent[], settings: AppSettings) {
  const tools: Record<string, unknown>[] = [];
  if (req.tools.length) {
    tools.push({
      functionDeclarations: req.tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        parameters: tool.parameters,
      })),
    });
  }
  if (settings.geminiSearch) tools.push({ googleSearch: {} });
  return {
    systemInstruction: { parts: [{ text: req.system }] },
    contents,
    tools: tools.length ? tools : undefined,
  };
}

export async function geminiChat(settings: AppSettings, model: string, req: ChatRequest): Promise<ProviderTurn> {
  const key = settings.keys.gemini.trim();
  if (!key) throw new Error("Paste your Gemini API key in Settings.");
  const contents = contentsFrom(req.messages);
  req.geminiContents = contents;
  const body = requestBody(req, contents, settings);

  if (!req.stream || req.tools.length) {
    const res = await postGemini(model, key, body, req.handlers?.signal);
    const json = (await res.json()) as GeminiResponse;
    const turn = readGeminiTurn(json);
    req.geminiContents = [...contents, { role: "model", parts: turn.rawParts || [] }];
    turn.providerContents = req.geminiContents.slice(contents.length);
    return turn;
  }

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify(body),
    signal: req.handlers?.signal,
  });
  if (!res.ok) throw new Error(await readError(res));
  let parts: GeminiPart[] = [];
  const sources: { title: string; url: string }[] = [];
  let spoken = "";
  for await (const data of readSse(res)) {
    if (data === "[DONE]") continue;
    const json = JSON.parse(data) as GeminiResponse;
    const chunk = readGeminiTurn(json);
    parts = mergeParts(parts, chunk.rawParts || []);
    const text = parts.map((part) => (typeof part.text === "string" ? part.text : "")).join("");
    if (text.length > spoken.length) {
      const delta = text.slice(spoken.length);
      spoken = text;
      req.handlers?.onText(delta);
    }
    if (chunk.sources?.length) sources.push(...chunk.sources);
  }
  if (sources.length) req.handlers?.onSources?.(sources);
  const turn = turnFromParts(parts, sources);
  req.geminiContents = [...contents, { role: "model", parts }];
  turn.providerContents = [{ role: "model", parts }];
  return turn;
}

interface GeminiResponse {
  candidates?: {
    content?: { parts?: GeminiPart[] };
    groundingMetadata?: { groundingChunks?: { web?: { title?: string; uri?: string } }[] };
  }[];
}

function readGeminiTurn(json: GeminiResponse): ProviderTurn {
  const parts = json.candidates?.[0]?.content?.parts || [];
  const sources = (json.candidates?.[0]?.groundingMetadata?.groundingChunks || [])
    .map((chunk) => ({ title: chunk.web?.title || chunk.web?.uri || "Source", url: chunk.web?.uri || "" }))
    .filter((source) => source.url);
  return turnFromParts(parts, sources);
}

export async function geminiFollowup(settings: AppSettings, model: string, req: ChatRequest, turn: ProviderTurn, results: string[]): Promise<ProviderTurn> {
  const key = settings.keys.gemini.trim();
  const prior = req.geminiContents || contentsFrom(req.messages);
  const modelParts = turn.rawParts?.length
    ? turn.rawParts
    : turn.toolCalls.map((call) => ({ functionCall: { name: call.name, args: call.args } }));
  const alreadyHasModel = prior[prior.length - 1]?.role === "model" && prior[prior.length - 1]?.parts === turn.rawParts;
  const contents: GeminiContent[] = alreadyHasModel ? [...prior] : [...prior, { role: "model", parts: modelParts }];
  const responses: GeminiPart[] = turn.toolCalls.map((call, index) => {
    const response: GeminiPart = { functionResponse: { name: call.name, response: { result: results[index] } } };
    const source = modelParts.find((part) => {
      const fn = part.functionCall as { id?: string; name?: string } | undefined;
      return fn?.name === call.name && (!call.id || !fn.id || fn.id === call.id);
    });
    const id = (source?.functionCall as { id?: string } | undefined)?.id;
    if (id) (response.functionResponse as { id?: string }).id = id;
    return response;
  });
  contents.push({ role: "user", parts: responses });
  const res = await postGemini(model, key, requestBody(req, contents, settings), req.handlers?.signal);
  const next = readGeminiTurn(await res.json());
  req.geminiContents = [...contents, { role: "model", parts: next.rawParts || [] }];
  next.providerContents = req.geminiContents.slice(contentsFrom(req.messages).length);
  return next;
}
