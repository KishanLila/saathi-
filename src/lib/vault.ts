import { decryptJson, encryptJson, isEncrypted, type EncryptedBlob } from "./crypto";
import { uid } from "./ids";

export interface VaultItem {
  id: string;
  title: string;
  kind: "login" | "key" | "contact" | "note";
  username: string;
  secret: string;
  note: string;
  updatedAt: string;
}

const KEY = "saathi.vault.v1";
const DEVICE = "saathi.vault.device.v1";

function deviceKey(): string {
  const existing = localStorage.getItem(DEVICE);
  if (existing) return existing;
  const fresh = `device-${crypto.randomUUID()}`;
  localStorage.setItem(DEVICE, fresh);
  return fresh;
}

export function vaultPassphrase(userPassphrase: string): string {
  return userPassphrase.trim() || deviceKey();
}

export async function loadVault(passphrase: string): Promise<VaultItem[]> {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  const parsed = JSON.parse(raw) as EncryptedBlob | VaultItem[];
  if (isEncrypted(parsed)) return decryptJson<VaultItem[]>(parsed, vaultPassphrase(passphrase));
  return [];
}

export async function saveVault(items: VaultItem[], passphrase: string): Promise<void> {
  const blob = await encryptJson(items, vaultPassphrase(passphrase));
  localStorage.setItem(KEY, JSON.stringify(blob));
  const meta = JSON.parse(localStorage.getItem("saathi.sync.meta.v1") || "{}") as Record<string, number>;
  meta.vault = Date.now();
  localStorage.setItem("saathi.sync.meta.v1", JSON.stringify(meta));
}

export function newVaultItem(partial: Partial<VaultItem> = {}): VaultItem {
  return {
    id: uid("vault"),
    title: partial.title || "New item",
    kind: partial.kind || "login",
    username: partial.username || "",
    secret: partial.secret || "",
    note: partial.note || "",
    updatedAt: new Date().toISOString(),
  };
}
