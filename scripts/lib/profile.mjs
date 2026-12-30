import { decryptJson } from "./crypto.mjs";
import { readJson } from "./io.mjs";

function visible(share, audience) {
  if (share === "never") return false;
  if (audience === "chat") return share === "ai";
  return share === "ai" || share === "jobs";
}

export function profilePrompt(state, audience = "jobs") {
  if (!state) return "";
  const lines = [];
  for (const field of state.fields || []) {
    if (!String(field.value || "").trim() || !visible(field.share, audience)) continue;
    lines.push(`${field.key}: ${String(field.value).trim()}`);
  }
  if (String(state.notes || "").trim() && visible(state.notesShare, audience)) lines.push(`Notes: ${String(state.notes).trim()}`);
  const memories = (state.memories || []).filter((memory) => visible(memory.share, audience));
  const ranked = memories.length > 12 ? memories.filter((memory) => memory.pinned).concat(memories.filter((memory) => !memory.pinned)).slice(0, 12) : memories;
  for (const memory of ranked) {
    lines.push(`Remembered: ${memory.text}`);
  }
  if (!lines.length) return "";
  return `About the user (personalise replies, sign with their name when useful, match their writing style):\n${lines.join("\n")}`;
}

function encryptedBlob(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.encrypted === true && raw.data) return raw;
  if (raw.encrypted && typeof raw.encrypted === "object" && raw.encrypted.data) return raw.encrypted;
  return null;
}

export async function loadJobProfilePrompt() {
  const passphrase = process.env.RESULTS_PASSPHRASE;
  if (!passphrase) return "";
  const files = [await readJson("sync/profile.json", null), await readJson("routines/profile.json", null)];
  for (const raw of files) {
    const blob = encryptedBlob(raw);
    if (!blob) {
      if (raw) console.warn("Skipping unencrypted profile file");
      continue;
    }
    try {
      return profilePrompt(decryptJson(blob, passphrase), "jobs");
    } catch {
      /* try the other encrypted copy */
    }
  }
  return "";
}

export function botNameFromEnv() {
  return process.env.BOT_NAME || "Saathi";
}
