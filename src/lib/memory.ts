import { listChats } from "./db";
import { uid } from "./ids";
import { loadProfile, saveProfile, type MemoryItem, type ShareMode } from "./profile";
import type { AppSettings, ChatThread } from "../types";

export interface ChatSummary {
  chatId: string;
  botId: string;
  title: string;
  summary: string;
  updatedAt: number;
}

const SUMMARY_KEY = "saathi.summaries.v1";

const REMEMBER =
  /^(?:please\s+)?(?:remember(?:\s+that)?|yaad rakhna|yaad rakhje|yaad rakh|याद रखना|याद रखो|યાદ રાખજે)\s*[:\-]?\s+(.+)$/i;
const FORGET = /^(?:please\s+)?(?:forget(?:\s+that)?|bhool jao|भूल जाओ|ભૂલી જા)\s*[:\-]?\s+(.+)$/i;

export function parseRemember(text: string): string | null {
  const match = text.trim().match(REMEMBER);
  return match?.[1]?.trim() || null;
}

export function parseForget(text: string): string | null {
  const match = text.trim().match(FORGET);
  return match?.[1]?.trim() || null;
}

export function loadSummaries(): ChatSummary[] {
  try {
    return JSON.parse(localStorage.getItem(SUMMARY_KEY) || "[]") as ChatSummary[];
  } catch {
    return [];
  }
}

export function saveSummaries(rows: ChatSummary[]): void {
  localStorage.setItem(SUMMARY_KEY, JSON.stringify(rows.slice(0, 200)));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.summaries = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
}

export function addMemory(text: string, partial: Partial<MemoryItem> = {}): MemoryItem {
  const state = loadProfile();
  const item: MemoryItem = {
    id: uid("mem"),
    text: text.trim(),
    share: partial.share || "ai",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    pinned: Boolean(partial.pinned),
    category: partial.category || "General",
    botId: partial.botId || "",
  };
  saveProfile({ ...state, memories: [item, ...state.memories] });
  return item;
}

export function updateMemory(id: string, partial: Partial<MemoryItem>): void {
  const state = loadProfile();
  saveProfile({
    ...state,
    memories: state.memories.map((memory) => (memory.id === id ? { ...memory, ...partial, updatedAt: new Date().toISOString() } : memory)),
  });
}

export function deleteMemory(id: string): MemoryItem | null {
  const state = loadProfile();
  const found = state.memories.find((memory) => memory.id === id) || null;
  saveProfile({ ...state, memories: state.memories.filter((memory) => memory.id !== id) });
  return found;
}

export function forgetMatching(query: string): MemoryItem[] {
  const state = loadProfile();
  const needle = query.trim().toLowerCase();
  const removed = state.memories.filter((memory) => memory.text.toLowerCase().includes(needle));
  saveProfile({ ...state, memories: state.memories.filter((memory) => !memory.text.toLowerCase().includes(needle)) });
  return removed;
}

export function restoreMemories(rows: MemoryItem[]): void {
  if (!rows.length) return;
  const state = loadProfile();
  const have = new Set(state.memories.map((memory) => memory.id));
  saveProfile({ ...state, memories: [...rows.filter((memory) => !have.has(memory.id)), ...state.memories] });
}

function tokens(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((token) => token.length > 1);
}

export function localEmbed(text: string): number[] {
  const vec = new Array(32).fill(0);
  for (const token of tokens(text)) {
    let hash = 0;
    for (let i = 0; i < token.length; i++) hash = (hash * 31 + token.charCodeAt(i)) >>> 0;
    vec[hash % 32] += 1;
  }
  const norm = Math.sqrt(vec.reduce((sum, n) => sum + n * n, 0)) || 1;
  return vec.map((n) => n / norm);
}

function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < n; i++) dot += a[i] * b[i];
  return dot;
}

export function rankMemories(memories: MemoryItem[], query: string, botId = "", limit = 8): MemoryItem[] {
  const visible = memories.filter((memory) => memory.share !== "never" && (!memory.botId || memory.botId === botId));
  if (visible.length <= limit) {
    return [...visible].sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }
  const qTokens = new Set(tokens(query));
  const qVec = localEmbed(query);
  return visible
    .map((memory) => {
      const overlap = tokens(memory.text).filter((token) => qTokens.has(token)).length;
      const embed = cosine(memory.embedding || localEmbed(memory.text), qVec);
      return { memory, score: (memory.pinned ? 5 : 0) + overlap * 2 + embed };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((row) => row.memory);
}

export async function maybeEmbed(text: string, settings: AppSettings): Promise<number[] | undefined> {
  if (settings.provider === "gemini" && settings.keys.gemini) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/text-embedding-004:embedContent?key=${encodeURIComponent(settings.keys.gemini)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ content: { parts: [{ text }] } }),
        },
      );
      if (res.ok) {
        const json = (await res.json()) as { embedding?: { values?: number[] } };
        if (json.embedding?.values?.length) return json.embedding.values;
      }
    } catch {
      /* fall back to the local vector */
    }
  }
  return localEmbed(text);
}

export function memoryPrompt(query: string, botId: string, audience: "chat" | "jobs" = "chat"): string {
  const ranked = rankMemories(loadProfile().memories, query, botId).filter((memory) =>
    audience === "chat" ? memory.share === "ai" : memory.share === "ai" || memory.share === "jobs",
  );
  if (!ranked.length) return "";
  return `Relevant memories:\n${ranked.map((memory) => `- ${memory.pinned ? "[pinned] " : ""}${memory.text}${memory.botId ? " (this bot)" : ""}`).join("\n")}`;
}

export function summarizeChat(chat: ChatThread): ChatSummary {
  const bits = chat.messages
    .filter((message) => message.role === "user" || message.role === "assistant")
    .slice(-8)
    .map((message) => `${message.role}: ${message.content.replace(/\s+/g, " ").slice(0, 180)}`);
  return {
    chatId: chat.id,
    botId: chat.botId || "saathi",
    title: chat.title,
    summary: bits.join(" | ").slice(0, 900),
    updatedAt: chat.updatedAt,
  };
}

export function storeChatSummary(chat: ChatThread): void {
  if (chat.dontRemember) {
    saveSummaries(loadSummaries().filter((row) => row.chatId !== chat.id));
    return;
  }
  const next = summarizeChat(chat);
  saveSummaries([next, ...loadSummaries().filter((row) => row.chatId !== chat.id)]);
}

export function recallPrompt(query: string, settings: AppSettings): string {
  if (!settings.chatHistoryRecall) return "";
  const qTokens = new Set(tokens(query));
  const ranked = loadSummaries()
    .map((row) => ({
      row,
      score: tokens(`${row.title} ${row.summary}`).filter((token) => qTokens.has(token)).length,
    }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  if (!ranked.length) return "";
  return `Earlier chats that may matter:\n${ranked.map((row) => `- ${row.row.title}: ${row.row.summary}`).join("\n")}`;
}

export async function searchPastChats(query: string, settings: AppSettings): Promise<string> {
  if (!settings.chatHistoryRecall) return "Chat-history recall is turned off in Settings.";
  const chats = (await listChats()).filter((chat) => !chat.dontRemember);
  const needle = query.trim().toLowerCase();
  const hits: string[] = [];
  for (const summary of loadSummaries()) {
    if (`${summary.title} ${summary.summary}`.toLowerCase().includes(needle)) {
      hits.push(`${summary.title}: ${summary.summary}`);
    }
  }
  for (const chat of chats) {
    for (const message of chat.messages) {
      if (message.content.toLowerCase().includes(needle)) {
        hits.push(`${chat.title}: ${message.content.slice(0, 220)}`);
        break;
      }
    }
  }
  return hits.slice(0, 8).join("\n") || "No past chat matched.";
}

export function searchMemories(query: string, category = ""): MemoryItem[] {
  const needle = query.trim().toLowerCase();
  return loadProfile().memories.filter((memory) => {
    if (category && (memory.category || "General") !== category) return false;
    if (!needle) return true;
    return `${memory.text} ${memory.category || ""}`.toLowerCase().includes(needle);
  });
}

export type { ShareMode };
