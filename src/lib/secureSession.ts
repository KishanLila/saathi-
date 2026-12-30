import { Capacitor, registerPlugin } from "@capacitor/core";
import { isDesktopApp } from "./desktop";
import type { AccountBundle } from "./loginCrypto";

interface SessionPlugin {
  saveSession(options: { value: string }): Promise<void>;
  loadSession(): Promise<{ value: string }>;
  clearSession(): Promise<void>;
}

const NativeSession = registerPlugin<SessionPlugin>("LumenOverlay");
const WEB_KEY = "saathi.session.v1";

async function desktopInvoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  if (!isDesktopApp()) return null;
  const api = (window as unknown as { __TAURI__?: { core?: { invoke: (c: string, a?: Record<string, unknown>) => Promise<T> } } }).__TAURI__;
  if (api?.core?.invoke) return api.core.invoke(cmd, args);
  const internals = window.__TAURI_INTERNALS__ as { invoke?: (c: string, a?: Record<string, unknown>) => Promise<T> } | undefined;
  if (internals?.invoke) return internals.invoke(cmd, args);
  return null;
}

function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach((b) => {
    s += String.fromCharCode(b);
  });
  return btoa(s);
}

async function webKey(): Promise<CryptoKey> {
  const raw = localStorage.getItem("saathi.session.device.v1");
  const bytes = raw ? Uint8Array.from(atob(raw), (c) => c.charCodeAt(0)) : crypto.getRandomValues(new Uint8Array(32));
  if (!raw) localStorage.setItem("saathi.session.device.v1", bytesToB64(bytes));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function webSave(value: string): Promise<void> {
  const key = await webKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(value));
  const payload = JSON.stringify({ iv: bytesToB64(iv), data: bytesToB64(new Uint8Array(cipher)) });
  await idbSet(payload);
}

async function webLoad(): Promise<string> {
  const payload = await idbGet();
  if (!payload) return "";
  const parsed = JSON.parse(payload) as { iv: string; data: string };
  const key = await webKey();
  const iv = Uint8Array.from(atob(parsed.iv), (c) => c.charCodeAt(0));
  const data = Uint8Array.from(atob(parsed.data), (c) => c.charCodeAt(0));
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data);
  return new TextDecoder().decode(plain);
}

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open("saathi-secure", 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains("session")) req.result.createObjectStore("session");
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(value: string): Promise<void> {
  const db = await idb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("session", "readwrite");
    tx.objectStore("session").put(value, WEB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(): Promise<string> {
  const db = await idb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("session", "readonly");
    const req = tx.objectStore("session").get(WEB_KEY);
    req.onsuccess = () => resolve(String(req.result || ""));
    req.onerror = () => reject(req.error);
  });
}

async function idbClear(): Promise<void> {
  const db = await idb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction("session", "readwrite");
    tx.objectStore("session").delete(WEB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function rememberSession(bundle: AccountBundle): Promise<void> {
  const value = JSON.stringify(bundle);
  try {
    if (Capacitor.isNativePlatform()) {
      await NativeSession.saveSession({ value });
      return;
    }
    if (isDesktopApp()) {
      await desktopInvoke("save_session", { value });
      return;
    }
  } catch {
    /* fall back to encrypted browser storage */
  }
  await webSave(value);
}

export async function loadRememberedSession(): Promise<AccountBundle | null> {
  try {
    let value = "";
    if (Capacitor.isNativePlatform()) value = (await NativeSession.loadSession()).value || "";
    else if (isDesktopApp()) value = (await desktopInvoke<string>("load_session")) || "";
    else value = await webLoad();
    if (!value) return null;
    return JSON.parse(value) as AccountBundle;
  } catch {
    return null;
  }
}

export async function clearRememberedSession(): Promise<void> {
  try {
    if (Capacitor.isNativePlatform()) await NativeSession.clearSession();
    else if (isDesktopApp()) await desktopInvoke("clear_session");
  } catch {
    /* also clear the browser copy */
  }
  await idbClear().catch(() => undefined);
}
