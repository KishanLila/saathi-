import type { ChatThread } from "../types";
import { migrateBotId } from "./bots";

const DB_NAME = "lumen";
const STORE = "chats";
const VERSION = 1;
const DELETED_KEY = "saathi.chats.deleted.v1";

export interface DeletedChat {
  id: string;
  updatedAt: number;
}

export function loadDeletedChats(): DeletedChat[] {
  try {
    return JSON.parse(localStorage.getItem(DELETED_KEY) || "[]") as DeletedChat[];
  } catch {
    return [];
  }
}

export function saveDeletedChats(rows: DeletedChat[]): void {
  localStorage.setItem(DELETED_KEY, JSON.stringify(rows.slice(0, 500)));
}

function stampChats(): void {
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.chats = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
  window.dispatchEvent(new Event("saathi-chats"));
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function listChats(): Promise<ChatThread[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).getAll();
    req.onsuccess = () => {
      const rows = (req.result as ChatThread[])
        .map((chat) => ({ ...chat, botId: migrateBotId(chat.botId || "saathi") }))
        .sort((a, b) => b.updatedAt - a.updatedAt);
      resolve(rows);
    };
    req.onerror = () => reject(req.error);
  });
}

export async function getChat(id: string): Promise<ChatThread | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(id);
    req.onsuccess = () => resolve(req.result as ChatThread | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function saveChat(chat: ChatThread): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(chat);
    tx.oncomplete = () => {
      stampChats();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  });
}

export async function dropChat(id: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteChat(id: string): Promise<void> {
  await dropChat(id);
  const deleted = loadDeletedChats().filter((row) => row.id !== id);
  deleted.unshift({ id, updatedAt: Date.now() });
  saveDeletedChats(deleted);
  stampChats();
}

export async function restoreChat(chat: ChatThread): Promise<void> {
  saveDeletedChats(loadDeletedChats().filter((row) => row.id !== chat.id));
  await saveChat(chat);
}

export async function replaceChats(chats: ChatThread[], deleted: DeletedChat[]): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    store.clear();
    for (const chat of chats) store.put(chat);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  saveDeletedChats(deleted);
  window.dispatchEvent(new Event("saathi-chats"));
}
