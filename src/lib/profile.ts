import type { AppSettings } from "../types";
import { encryptJson, decryptJson, isEncrypted } from "./crypto";
import { readJsonFile, writeJsonFile } from "./github";
import { uid } from "./ids";
import type { Occasion } from "./festivals";

export type ShareMode = "ai" | "jobs" | "never";

export interface ProfileField {
  id: string;
  key: string;
  value: string;
  share: ShareMode;
}

export interface MemoryItem {
  id: string;
  text: string;
  share: ShareMode;
  createdAt: string;
  updatedAt?: string;
  pinned?: boolean;
  category?: string;
  botId?: string;
  embedding?: number[];
}

export interface MemoryProposal {
  id: string;
  text: string;
  createdAt: string;
  status: "pending" | "approved" | "rejected";
}

export interface ProfileState {
  fields: ProfileField[];
  memories: MemoryItem[];
  proposals: MemoryProposal[];
  notes: string;
  notesShare: ShareMode;
  occasions: Occasion[];
}

const KEY = "lumen.profile.v1";

export const DEFAULT_FIELDS: { key: string; value: string }[] = [
  { key: "Name", value: "Kishan" },
  { key: "Preferred language", value: "English, Hindi, or Gujarati — match the message" },
  { key: "City", value: "" },
  { key: "Time zone", value: "Asia/Kolkata" },
  { key: "Work", value: "" },
  { key: "Family", value: "" },
  { key: "Likes", value: "" },
  { key: "Frequently used addresses", value: "" },
  { key: "Writing style", value: "" },
];

export function defaultProfile(): ProfileState {
  return {
    fields: DEFAULT_FIELDS.map((field) => ({ id: uid("pf"), key: field.key, value: field.value, share: "ai" })),
    memories: [],
    proposals: [],
    notes: "",
    notesShare: "ai",
    occasions: [],
  };
}

export function loadProfile(): ProfileState {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      const fresh = defaultProfile();
      localStorage.setItem(KEY, JSON.stringify(fresh));
      return fresh;
    }
    const parsed = JSON.parse(raw) as Partial<ProfileState>;
    const base = defaultProfile();
    return {
      fields: parsed.fields?.length ? parsed.fields : base.fields,
      memories: parsed.memories || [],
      proposals: parsed.proposals || [],
      notes: parsed.notes || "",
      notesShare: parsed.notesShare || "ai",
      occasions: parsed.occasions || [],
    };
  } catch {
    return defaultProfile();
  }
}

export function saveProfile(state: ProfileState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.profile = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
  window.dispatchEvent(new Event("lumen-profile"));
}

function visible(share: ShareMode, audience: "chat" | "jobs"): boolean {
  if (share === "never") return false;
  if (audience === "chat") return share === "ai";
  return share === "ai" || share === "jobs";
}

export function profilePrompt(state: ProfileState, audience: "chat" | "jobs", includeMemories = true): string {
  const lines: string[] = [];
  for (const field of state.fields) {
    if (!field.value.trim() || !visible(field.share, audience)) continue;
    lines.push(`${field.key}: ${field.value.trim()}`);
  }
  if (state.notes.trim() && visible(state.notesShare, audience)) lines.push(`Notes: ${state.notes.trim()}`);
  if (includeMemories) {
    for (const memory of state.memories) {
      if (!visible(memory.share, audience)) continue;
      lines.push(`Remembered: ${memory.text}`);
    }
  }
  if (!lines.length) return "";
  return `About the user (use this to personalise replies, sign messages with their name when useful, and match their writing style):\n${lines.join("\n")}`;
}

export function chatProfilePrompt(): string {
  return profilePrompt(loadProfile(), "chat", false);
}

export function proposeMemory(text: string): MemoryProposal {
  const state = loadProfile();
  const proposal: MemoryProposal = { id: uid("mem"), text: text.trim(), createdAt: new Date().toISOString(), status: "pending" };
  saveProfile({ ...state, proposals: [proposal, ...state.proposals] });
  return proposal;
}

export function pendingProposals(state = loadProfile()): MemoryProposal[] {
  return state.proposals.filter((p) => p.status === "pending");
}

export async function syncProfileToRepo(settings: AppSettings, state: ProfileState): Promise<void> {
  if (!settings.resultsPassphrase) {
    throw new Error("Set a results passphrase in Settings before syncing About me. Personal details are never written to the repo unencrypted.");
  }
  const blob = await encryptJson(state, settings.resultsPassphrase);
  await writeJsonFile(settings, "routines/profile.json", blob, "Update encrypted About me profile");
}

export async function loadProfileFromRepo(settings: AppSettings): Promise<ProfileState | null> {
  const raw = await readJsonFile<unknown>(settings, "routines/profile.json", null);
  if (!raw) return null;
  if (!isEncrypted(raw)) {
    throw new Error("The repo profile is not encrypted. Saathi will not load unencrypted personal details from GitHub.");
  }
  if (!settings.resultsPassphrase) throw new Error("Enter the results passphrase to open the encrypted About me profile.");
  return decryptJson<ProfileState>(raw, settings.resultsPassphrase);
}

export function botIdentity(settings: AppSettings): string {
  const name = settings.botName.trim() || "Saathi";
  return `You are ${name}, the user's personal companion assistant. Helpers such as Nova, Mailo, Tika, Scout, Bolt, and Pixel keep their own names. If the user says remember or forget, that is already handled. If a lasting personal fact appears without that command, call propose_memory and ask the user to approve it. Use search_past_chats when an earlier conversation may matter. Never store secrets the user marked private.`;
}
