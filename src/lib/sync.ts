import type { AppSettings } from "../types";
import { decryptJson, encryptJson, isEncrypted, type EncryptedBlob } from "./crypto";
import { listChats, loadDeletedChats, replaceChats } from "./db";
import { mergeChatSync, readChatPayload } from "./chatHistory";
import { getFile, putFile } from "./github";
import { loadLibraryIndex, saveLibraryIndex, type LibraryFile } from "./library";
import { loadProfile, saveProfile, type ProfileState } from "./profile";
import { loadSkillCache, saveSkillCache, type Skill } from "./skills";
import { loadBots, saveBots, type SaathiBot } from "./bots";
import { loadVault, saveVault, type VaultItem } from "./vault";
import { loadSettings, saveSettings } from "./settings";
import { loadAccount, saveAccount, type LinkedDevice } from "./account";
import { loadRoutines, saveRoutines } from "./github";
import type { RoutinesFile } from "../types";
import { loadSummaries, saveSummaries, type ChatSummary } from "./memory";

export interface SyncItem {
  id: string;
  kind: string;
  updatedAt: number;
  deviceId: string;
  payload: unknown;
}

interface SyncFile {
  updatedAt: number;
  deviceId: string;
  encrypted: EncryptedBlob;
}

const KINDS = ["bots", "chats", "settings", "routines", "skills", "profile", "library", "vault", "characters", "devices", "summaries"] as const;
const META = "saathi.sync.meta.v1";

function loadMeta(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(META) || "{}") as Record<string, number>;
  } catch {
    return {};
  }
}

function kindStamp(kind: string, fallback = 1): number {
  return loadMeta()[kind] || fallback;
}

export function lastWriteWins<T extends { updatedAt: number }>(local: T | null, remote: T | null): T | null {
  if (!local) return remote;
  if (!remote) return local;
  return remote.updatedAt > local.updatedAt ? remote : local;
}

function pathFor(kind: string): string {
  return `sync/${kind}.json`;
}

async function readRemote(settings: AppSettings, passphrase: string, kind: string): Promise<SyncItem | null> {
  const file = await getFile(settings, pathFor(kind));
  if (!file) return null;
  const parsed = JSON.parse(file.text) as SyncFile;
  if (!isEncrypted(parsed.encrypted)) return null;
  const payload = await decryptJson<unknown>(parsed.encrypted, passphrase);
  return { id: kind, kind, updatedAt: parsed.updatedAt, deviceId: parsed.deviceId, payload };
}

async function writeRemote(settings: AppSettings, passphrase: string, item: SyncItem): Promise<void> {
  const current = await getFile(settings, pathFor(item.kind));
  const encrypted = await encryptJson(item.payload, passphrase);
  const body: SyncFile = { updatedAt: item.updatedAt, deviceId: item.deviceId, encrypted };
  await putFile(settings, pathFor(item.kind), `${JSON.stringify(body)}\n`, `Sync ${item.kind} from Saathi`, current?.sha);
}

async function localItems(settings: AppSettings, passphrase: string): Promise<SyncItem[]> {
  const account = loadAccount();
  const chats = await listChats();
  const vault = passphrase ? await loadVault(passphrase).catch(() => [] as VaultItem[]) : [];
  let routines: RoutinesFile = { timezone: settings.timezone || "Asia/Kolkata", routines: [] };
  try {
    routines = await loadRoutines(settings);
  } catch {
    /* repo may be unset */
  }
  return [
    { id: "bots", kind: "bots", updatedAt: kindStamp("bots"), deviceId: account.deviceId, payload: loadBots(settings.botName) },
    { id: "chats", kind: "chats", updatedAt: Math.max(kindStamp("chats"), chats[0]?.updatedAt || 1), deviceId: account.deviceId, payload: { chats, deleted: loadDeletedChats() } },
    { id: "settings", kind: "settings", updatedAt: kindStamp("settings"), deviceId: account.deviceId, payload: settings },
    { id: "routines", kind: "routines", updatedAt: kindStamp("routines"), deviceId: account.deviceId, payload: routines },
    { id: "skills", kind: "skills", updatedAt: kindStamp("skills"), deviceId: account.deviceId, payload: loadSkillCache() },
    { id: "profile", kind: "profile", updatedAt: kindStamp("profile"), deviceId: account.deviceId, payload: loadProfile() },
    { id: "library", kind: "library", updatedAt: kindStamp("library"), deviceId: account.deviceId, payload: loadLibraryIndex() },
    { id: "vault", kind: "vault", updatedAt: kindStamp("vault"), deviceId: account.deviceId, payload: vault },
    { id: "summaries", kind: "summaries", updatedAt: kindStamp("summaries"), deviceId: account.deviceId, payload: loadSummaries() },
    {
      id: "characters",
      kind: "characters",
      updatedAt: kindStamp("characters", kindStamp("settings")),
      deviceId: account.deviceId,
      payload: { activeHelper: settings.activeHelper, helperCount: settings.helperCount, helpersEnabled: settings.helpersEnabled, activeBotId: settings.activeBotId },
    },
    {
      id: "devices",
      kind: "devices",
      updatedAt: kindStamp("devices"),
      deviceId: account.deviceId,
      payload: upsertDevice(account.devices, {
        id: account.deviceId,
        name: account.deviceName,
        kind: (navigator.userAgent.includes("Android") ? "android" : navigator.userAgent.includes("Windows") ? "windows" : window.__TAURI_INTERNALS__ ? "desktop" : "web") as LinkedDevice["kind"],
        lastSeen: new Date().toISOString(),
      }),
    },
  ];
}

function upsertDevice(devices: LinkedDevice[], next: LinkedDevice): LinkedDevice[] {
  return [next, ...devices.filter((device) => device.id !== next.id)].slice(0, 20);
}

async function applyItem(item: SyncItem, passphrase: string): Promise<void> {
  if (item.kind === "bots") saveBots(Array.isArray(item.payload) ? item.payload as SaathiBot[] : loadBots());
  if (item.kind === "chats") {
    const payload = readChatPayload(item.payload);
    await replaceChats(payload.chats, payload.deleted);
  }
  if (item.kind === "settings") {
    const remote = (item.payload || {}) as Partial<AppSettings>;
    const local = loadSettings();
    saveSettings({
      ...local,
      ...remote,
      githubToken: remote.githubToken || local.githubToken,
      models: { ...local.models, ...(remote.models || {}) },
      keys: { ...local.keys, ...(remote.keys || {}) },
      connectors: { ...local.connectors, ...(remote.connectors || {}) },
      permissions: { ...local.permissions, ...(remote.permissions || {}) },
    });
  }
  if (item.kind === "skills") saveSkillCache(item.payload as Skill[]);
  if (item.kind === "profile") saveProfile(item.payload as ProfileState);
  if (item.kind === "library") saveLibraryIndex(item.payload as LibraryFile[]);
  if (item.kind === "vault") await saveVault(item.payload as VaultItem[], passphrase);
  if (item.kind === "summaries") saveSummaries(item.payload as ChatSummary[]);
  if (item.kind === "characters") {
    const chars = item.payload as { activeHelper: string; helperCount: number; helpersEnabled: boolean; activeBotId: string };
    const { migrateCharacterId } = await import("../mascots/cast");
    const { migrateBotId } = await import("./bots");
    saveSettings({ ...loadSettings(), ...chars, activeHelper: migrateCharacterId(chars.activeHelper), activeBotId: migrateBotId(chars.activeBotId) });
  }
  if (item.kind === "devices") {
    const account = loadAccount();
    saveAccount({ ...account, devices: item.payload as LinkedDevice[] });
  }
}

export async function syncAccount(
  settings: AppSettings,
  passphrase: string,
  onProgress?: (message: string) => void,
): Promise<string> {
  if (!settings.githubToken || !settings.githubOwner || !settings.githubRepo) {
    throw new Error("Add the GitHub token, username, and repository to sync.");
  }
  if (!passphrase.trim()) throw new Error("Enter the sync passphrase.");
  const account = loadAccount();
  onProgress?.("Checking this device…");
  const locals = await localItems(settings, passphrase);
  for (const kind of KINDS) {
    onProgress?.(`Syncing ${kind}…`);
    const local = locals.find((item) => item.kind === kind) || null;
    let remote: SyncItem | null = null;
    try {
      remote = await readRemote(settings, passphrase, kind);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (/GitHub|403|401|404/.test(message)) throw err instanceof Error ? err : new Error(message);
      throw new Error("Could not decrypt sync files. Check the passphrase.");
    }
    if (kind === "chats" && local) {
      const merged = mergeChatSync(readChatPayload(local.payload), remote ? readChatPayload(remote.payload) : { chats: [], deleted: [] });
      const mergedItem: SyncItem = {
        ...local,
        updatedAt: Math.max(local.updatedAt, remote?.updatedAt || 0, merged.chats[0]?.updatedAt || 1),
        payload: merged,
      };
      const localPayload = readChatPayload(local.payload);
      const localChanged = JSON.stringify(localPayload) !== JSON.stringify(merged);
      if (localChanged) await applyItem(mergedItem, passphrase);
      const remotePayload = remote ? readChatPayload(remote.payload) : null;
      const changed = !remotePayload
        || JSON.stringify(remotePayload.chats.map((chat) => [chat.id, chat.updatedAt, chat.pinned, chat.archived, chat.folder, chat.title, chat.dontRemember]))
          !== JSON.stringify(merged.chats.map((chat) => [chat.id, chat.updatedAt, chat.pinned, chat.archived, chat.folder, chat.title, chat.dontRemember]))
        || JSON.stringify(remotePayload.deleted) !== JSON.stringify(merged.deleted);
      if (changed) await writeRemote(settings, passphrase, mergedItem);
      continue;
    }
    const winner = lastWriteWins(local, remote);
    if (!winner) continue;
    if (remote && winner === remote && (!local || remote.updatedAt > local.updatedAt)) {
      if (kind === "routines") {
        try {
          await saveRoutines(settings, remote.payload as RoutinesFile);
        } catch {
          /* keep local routines if the repo write is blocked */
        }
      }
      await applyItem(remote, passphrase);
    } else if (local) {
      await writeRemote(settings, passphrase, local);
    }
  }
  onProgress?.("Finishing sign-in…");
  const devicesItem = await readRemote(settings, passphrase, "devices").catch(() => null);
  saveAccount({
    ...loadAccount(),
    signedIn: true,
    localOnly: false,
    lastSyncAt: new Date().toISOString(),
    lastSyncError: "",
    devices: (devicesItem?.payload as LinkedDevice[]) || account.devices,
  });
  window.dispatchEvent(new Event("saathi-synced"));
  return "Synced.";
}

export async function makeLinkPayload(settings: AppSettings, passphrase: string): Promise<string> {
  const blob = await encryptJson(
    {
      githubOwner: settings.githubOwner,
      githubRepo: settings.githubRepo,
      githubBranch: settings.githubBranch,
      githubToken: settings.githubToken,
    },
    passphrase,
  );
  return `saathi-link:${btoa(JSON.stringify(blob))}`;
}

export async function readLinkPayload(text: string, passphrase: string): Promise<Partial<AppSettings>> {
  const raw = text.trim().replace(/^saathi-link:/, "");
  const blob = JSON.parse(atob(raw)) as EncryptedBlob;
  return decryptJson<Partial<AppSettings>>(blob, passphrase);
}
