import type { ChatThread } from "../types";

export type ChatBucket = "Pinned" | "Today" | "Yesterday" | "Previous 7 days" | "Older";

function istDay(ms: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(ms));
}

function dayDiff(updatedAt: number, now: number): number {
  const a = Date.parse(`${istDay(updatedAt)}T00:00:00+05:30`);
  const b = Date.parse(`${istDay(now)}T00:00:00+05:30`);
  return Math.round((b - a) / 86400000);
}

export function chatBucket(chat: ChatThread, now = Date.now()): ChatBucket {
  if (chat.pinned) return "Pinned";
  const diff = dayDiff(chat.updatedAt, now);
  if (diff <= 0) return "Today";
  if (diff === 1) return "Yesterday";
  if (diff <= 7) return "Previous 7 days";
  return "Older";
}

export function visibleHistory(chats: ChatThread[], botId: string, query: string, showArchived: boolean): ChatThread[] {
  const needle = query.trim().toLowerCase();
  return chats
    .filter((chat) => (chat.botId || "saathi") === botId)
    .filter((chat) => (showArchived ? chat.archived : !chat.archived))
    .filter((chat) => !needle || `${chat.title} ${chat.folder || ""} ${chat.messages.map((m) => m.content).join(" ")}`.toLowerCase().includes(needle))
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);
}

export function groupHistory(chats: ChatThread[], now = Date.now()): { label: string; chats: ChatThread[] }[] {
  const folders = new Map<string, ChatThread[]>();
  const buckets: Record<ChatBucket, ChatThread[]> = {
    Pinned: [],
    Today: [],
    Yesterday: [],
    "Previous 7 days": [],
    Older: [],
  };
  for (const chat of chats) {
    if (chat.folder && !chat.pinned) {
      const list = folders.get(chat.folder) || [];
      list.push(chat);
      folders.set(chat.folder, list);
      continue;
    }
    buckets[chatBucket(chat, now)].push(chat);
  }
  const groups: { label: string; chats: ChatThread[] }[] = [];
  (["Pinned", "Today", "Yesterday", "Previous 7 days", "Older"] as ChatBucket[]).forEach((label) => {
    if (buckets[label].length) groups.push({ label, chats: buckets[label] });
  });
  for (const [folder, rows] of folders) groups.push({ label: `Folder · ${folder}`, chats: rows });
  return groups;
}

export interface DeletedChat {
  id: string;
  updatedAt: number;
}

export interface ChatSyncPayload {
  chats: ChatThread[];
  deleted: DeletedChat[];
}

export function readChatPayload(payload: unknown): ChatSyncPayload {
  if (Array.isArray(payload)) return { chats: payload as ChatThread[], deleted: [] };
  const value = payload as Partial<ChatSyncPayload> | null;
  return { chats: value?.chats || [], deleted: value?.deleted || [] };
}

export function mergeChatSync(local: ChatSyncPayload, remote: ChatSyncPayload): ChatSyncPayload {
  const deleted = new Map<string, number>();
  for (const row of [...local.deleted, ...remote.deleted]) {
    deleted.set(row.id, Math.max(deleted.get(row.id) || 0, row.updatedAt));
  }
  const chats = new Map<string, ChatThread>();
  for (const chat of [...local.chats, ...remote.chats]) {
    const previous = chats.get(chat.id);
    if (!previous || chat.updatedAt > previous.updatedAt) chats.set(chat.id, chat);
  }
  const kept = [...chats.values()]
    .filter((chat) => (deleted.get(chat.id) || 0) < chat.updatedAt)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const tombstones = [...deleted.entries()]
    .filter(([id, updatedAt]) => {
      const chat = chats.get(id);
      return !chat || updatedAt >= chat.updatedAt;
    })
    .map(([id, updatedAt]) => ({ id, updatedAt }));
  return { chats: kept, deleted: tombstones };
}
