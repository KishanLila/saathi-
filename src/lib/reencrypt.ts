import { decryptJson, encryptJson, isEncrypted } from "./crypto";
import { getFile, putFile } from "./github";
import type { AppSettings } from "../types";

const KINDS = ["bots", "chats", "settings", "routines", "skills", "profile", "library", "vault", "characters", "devices", "summaries"];

export async function syncFilesNeedOldPassphrase(settings: AppSettings, password: string): Promise<boolean> {
  for (const kind of KINDS) {
    const file = await getFile(settings, `sync/${kind}.json`);
    if (!file) continue;
    const parsed = JSON.parse(file.text) as { encrypted?: unknown };
    if (!isEncrypted(parsed.encrypted)) continue;
    try {
      await decryptJson(parsed.encrypted, password);
    } catch {
      return true;
    }
  }
  return false;
}

export async function reencryptSyncFiles(settings: AppSettings, oldPassphrase: string, newPassphrase: string): Promise<void> {
  for (const kind of KINDS) {
    const file = await getFile(settings, `sync/${kind}.json`);
    if (!file) continue;
    const parsed = JSON.parse(file.text) as { updatedAt: number; deviceId: string; encrypted: unknown };
    if (!isEncrypted(parsed.encrypted)) continue;
    const payload = await decryptJson<unknown>(parsed.encrypted, oldPassphrase);
    const encrypted = await encryptJson(payload, newPassphrase);
    await putFile(settings, `sync/${kind}.json`, `${JSON.stringify({ ...parsed, encrypted })}\n`, `Re-encrypt ${kind}`, file.sha);
  }
}
