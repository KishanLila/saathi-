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

export async function loadJobProfilePrompt() {
  const raw = await readJson("routines/profile.json", null);
  if (!raw) return "";
  if (!raw.encrypted) {
    console.warn("Skipping unencrypted routines/profile.json");
    return "";
  }
  const passphrase = process.env.RESULTS_PASSPHRASE;
  if (!passphrase) return "";
  try {
    return profilePrompt(decryptJson(raw, passphrase), "jobs");
  } catch {
    return "";
  }
}

export function botNameFromEnv() {
  return process.env.BOT_NAME || "Saathi";
}
