import { Capacitor, registerPlugin } from "@capacitor/core";
import type { AppSettings } from "../types";

export interface OverlayStatus {
  native: boolean;
  running: boolean;
  overlayGranted: boolean;
  notificationsGranted: boolean;
  micGranted: boolean;
  cameraGranted: boolean;
  exactAlarmsGranted: boolean;
  batteryExempt: boolean;
}

interface LumenOverlayPlugin {
  start(options: OverlayConfig): Promise<OverlayStatus>;
  stop(): Promise<OverlayStatus>;
  status(): Promise<OverlayStatus>;
  requestOverlay(): Promise<OverlayStatus>;
  requestNotifications(): Promise<OverlayStatus>;
  requestMic(): Promise<OverlayStatus>;
  requestCamera(): Promise<OverlayStatus>;
  requestExactAlarms(): Promise<OverlayStatus>;
  requestBatteryExemption(): Promise<OverlayStatus>;
  openAppSettings(): Promise<OverlayStatus>;
  sync(options: OverlayConfig): Promise<void>;
  showBubble(options: { title: string; body: string }): Promise<void>;
  scheduleAlarm(options: { id: string; title: string; body: string; at: number }): Promise<void>;
  consumeShare(): Promise<{ text?: string; imageDataUrl?: string }>;
  captureScreen(): Promise<{ dataUrl: string }>;
  diagnostics(): Promise<OverlayStatus & { crashLog?: string; sdk?: number }>;
  openDeepLink(options: { kind: string }): Promise<OverlayStatus>;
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
    return { native: false, running: false, overlayGranted: false, notificationsGranted: false, micGranted: false, cameraGranted: false, exactAlarmsGranted: false, batteryExempt: false };
  }
  try {
    return await LumenOverlay.status();
  } catch {
    return { native: true, running: false, overlayGranted: false, notificationsGranted: false, micGranted: false, cameraGranted: false, exactAlarmsGranted: false, batteryExempt: false };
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

export async function requestCameraPermission(): Promise<OverlayStatus> {
  return LumenOverlay.requestCamera();
}

export async function requestExactAlarmPermission(): Promise<OverlayStatus> {
  return LumenOverlay.requestExactAlarms();
}

export async function requestBatteryExemption(): Promise<OverlayStatus> {
  return LumenOverlay.requestBatteryExemption();
}

export async function openAppSettings(): Promise<OverlayStatus> {
  return LumenOverlay.openAppSettings();
}

const ONBOARD_KEY = "saathi.permissions.onboarded.v1";

export function permissionsOnboarded(): boolean {
  return localStorage.getItem(ONBOARD_KEY) === "1";
}

export function markPermissionsOnboarded(): void {
  localStorage.setItem(ONBOARD_KEY, "1");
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

export async function overlayDiagnostics(): Promise<OverlayStatus & { crashLog?: string }> {
  if (!isNativeApp()) return { ...(await overlayStatus()), crashLog: "" };
  try {
    return await LumenOverlay.diagnostics();
  } catch {
    return { ...(await overlayStatus()), crashLog: "" };
  }
}

export async function openFixLink(kind: string): Promise<void> {
  if (!isNativeApp()) {
    location.hash = "#/overlay-setup";
    return;
  }
  await LumenOverlay.openDeepLink({ kind });
}

export async function captureScreen(): Promise<string> {
  const result = await LumenOverlay.captureScreen();
  if (!result.dataUrl) throw new Error("Screen capture was cancelled.");
  return result.dataUrl;
}
