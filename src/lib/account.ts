export interface LinkedDevice {
  id: string;
  name: string;
  kind: "web" | "android" | "windows" | "desktop";
  lastSeen: string;
}

export interface AccountState {
  signedIn: boolean;
  localOnly: boolean;
  deviceId: string;
  deviceName: string;
  devices: LinkedDevice[];
  lastSyncAt: string;
  lastSyncError: string;
}

const KEY = "saathi.account.v1";

export function deviceKind(): LinkedDevice["kind"] {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return "android";
  if (/Windows/i.test(ua)) return "windows";
  if (window.__TAURI_INTERNALS__ || window.__TAURI__) return "desktop";
  return "web";
}

export function defaultDeviceName(): string {
  const kind = deviceKind();
  if (kind === "android") return "Android phone";
  if (kind === "windows") return "Windows PC";
  if (kind === "desktop") return "Desktop app";
  return "Web browser";
}

export function loadAccount(): AccountState {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || "") as AccountState;
    if (parsed?.deviceId) return { ...emptyAccount(), ...parsed, devices: parsed.devices || [] };
  } catch {
    /* fresh */
  }
  const fresh = emptyAccount();
  localStorage.setItem(KEY, JSON.stringify(fresh));
  return fresh;
}

function emptyAccount(): AccountState {
  return {
    signedIn: false,
    localOnly: false,
    deviceId: `dev_${crypto.randomUUID()}`,
    deviceName: defaultDeviceName(),
    devices: [],
    lastSyncAt: "",
    lastSyncError: "",
  };
}

export function saveAccount(state: AccountState): void {
  localStorage.setItem(KEY, JSON.stringify(state));
  window.dispatchEvent(new Event("saathi-account"));
}

export function needsSignIn(account = loadAccount()): boolean {
  return !account.signedIn && !account.localOnly;
}

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
    __TAURI__?: unknown;
  }
}
