import { Capacitor, registerPlugin } from "@capacitor/core";
import type { AppSettings } from "../types";

export interface OverlayStatus {
  native: boolean;
  running: boolean;
  overlayGranted: boolean;
  notificationsGranted: boolean;
  micGranted: boolean;
}

interface LumenOverlayPlugin {
  start(options: OverlayConfig): Promise<OverlayStatus>;
  stop(): Promise<OverlayStatus>;
  status(): Promise<OverlayStatus>;
  requestOverlay(): Promise<OverlayStatus>;
  requestNotifications(): Promise<OverlayStatus>;
  requestMic(): Promise<OverlayStatus>;
  sync(options: OverlayConfig): Promise<void>;
  showBubble(options: { title: string; body: string }): Promise<void>;
  scheduleAlarm(options: { id: string; title: string; body: string; at: number }): Promise<void>;
  consumeShare(): Promise<{ text?: string; imageDataUrl?: string }>;
  captureScreen(): Promise<{ dataUrl: string }>;
}

export interface OverlayConfig {
  helperCount: number;
  activeHelper: string;
  githubOwner: string;
  githubRepo: string;
  githubBranch: string;
  githubToken: string;
  ntfyTopic: string;
  uiLang: string;
  settingsJson: string;
}

const LumenOverlay = registerPlugin<LumenOverlayPlugin>("LumenOverlay");

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export function overlayConfig(settings: AppSettings): OverlayConfig {
  return {
    helperCount: settings.helperCount,
    activeHelper: settings.activeHelper,
    githubOwner: settings.githubOwner,
    githubRepo: settings.githubRepo,
    githubBranch: settings.githubBranch || "main",
    githubToken: settings.githubToken,
    ntfyTopic: settings.connectors.ntfyTopic,
    uiLang: settings.uiLang,
    settingsJson: JSON.stringify(settings),
  };
}

export async function overlayStatus(): Promise<OverlayStatus> {
  if (!isNativeApp()) {
    return { native: false, running: false, overlayGranted: false, notificationsGranted: false, micGranted: false };
  }
  try {
    return await LumenOverlay.status();
  } catch {
    return { native: true, running: false, overlayGranted: false, notificationsGranted: false, micGranted: false };
  }
}

export async function startOverlay(settings: AppSettings): Promise<OverlayStatus> {
  return LumenOverlay.start(overlayConfig(settings));
}

export async function stopOverlay(): Promise<OverlayStatus> {
  return LumenOverlay.stop();
}

export async function requestOverlayPermission(): Promise<OverlayStatus> {
  return LumenOverlay.requestOverlay();
}

export async function requestNotificationPermission(): Promise<OverlayStatus> {
  return LumenOverlay.requestNotifications();
}

export async function requestMicPermission(): Promise<OverlayStatus> {
  return LumenOverlay.requestMic();
}

export async function syncOverlay(settings: AppSettings): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LumenOverlay.sync(overlayConfig(settings));
  } catch {
    /* plugin missing in web preview */
  }
}

export async function showNativeBubble(title: string, body: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LumenOverlay.showBubble({ title, body });
  } catch {
    /* ignore */
  }
}

export async function scheduleNativeAlarm(id: string, body: string, dueAt: string): Promise<void> {
  if (!isNativeApp()) return;
  try {
    await LumenOverlay.scheduleAlarm({ id, title: "Saathi reminder", body, at: new Date(dueAt).getTime() });
  } catch {
    /* web notifications still fire while the app is open */
  }
}

export async function consumeSharedPayload(): Promise<{ text?: string; imageDataUrl?: string } | null> {
  if (!isNativeApp()) return null;
  try {
    return await LumenOverlay.consumeShare();
  } catch {
    return null;
  }
}

export async function captureScreen(): Promise<string> {
  const result = await LumenOverlay.captureScreen();
  if (!result.dataUrl) throw new Error("Screen capture was cancelled.");
  return result.dataUrl;
}
