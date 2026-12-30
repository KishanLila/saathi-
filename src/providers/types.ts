import type { ChatMessage, StreamHandlers, ToolSpec } from "../types";

export interface ProviderTurn {
  text: string;
  toolCalls: { id: string; name: string; args: Record<string, unknown>; raw?: Record<string, unknown> }[];
  sources?: { title: string; url: string }[];
  rawParts?: Record<string, unknown>[];
  rawToolCalls?: Record<string, unknown>[];
  providerContents?: { role: string; parts: Record<string, unknown>[] }[];
  providerMessages?: Record<string, unknown>[];
}

export interface ChatRequest {
  system: string;
  messages: ChatMessage[];
  tools: ToolSpec[];
  stream: boolean;
  handlers?: StreamHandlers;
  geminiContents?: { role: string; parts: Record<string, unknown>[] }[];
  openaiMessages?: Record<string, unknown>[];
}

export function dataUrlToBase64(dataUrl: string): { mimeType: string; data: string } {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return { mimeType: "image/jpeg", data: dataUrl };
  return { mimeType: match[1], data: match[2] };
}

export function parseJsonArgs(raw: string): Record<string, unknown> {
  try {
    const value = JSON.parse(raw || "{}") as unknown;
    return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
