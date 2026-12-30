import { useEffect, useState } from "react";
import {
  isNativeApp,
  markPermissionsOnboarded,
  openAppSettings,
  overlayStatus,
  requestBatteryExemption,
  requestCameraPermission,
  requestExactAlarmPermission,
  requestMicPermission,
  requestNotificationPermission,
  requestOverlayPermission,
  startOverlay,
  type OverlayStatus,
} from "../lib/native";
import type { AppSettings } from "../types";
import { Logo } from "./Logo";

type StepId = "notifications" | "mic" | "camera" | "overlay" | "alarms" | "battery";

const STEPS: { id: StepId; title: string; reason: string; settingsPage: boolean }[] = [
  { id: "notifications", title: "Notifications", reason: "Reminders, routine results, and the overlay notice need permission to appear.", settingsPage: false },
  { id: "mic", title: "Microphone", reason: "Talk mode and voice notes need the microphone.", settingsPage: false },
  { id: "camera", title: "Camera", reason: "The scanner uses the camera to read documents.", settingsPage: false },
  { id: "overlay", title: "Display over other apps", reason: "Helpers can walk over WhatsApp, Chrome, and the home screen.", settingsPage: true },
  { id: "alarms", title: "Exact alarms", reason: "Medicine, bill, and reminder alerts need exact alarm access.", settingsPage: true },
  { id: "battery", title: "Battery optimisation", reason: "Optional. Exempting Saathi keeps reminders reliable while the phone sleeps.", settingsPage: true },
];

function granted(status: OverlayStatus | null, id: StepId): boolean {
  if (!status) return false;
  if (id === "notifications") return status.notificationsGranted;
  if (id === "mic") return status.micGranted;
  if (id === "camera") return status.cameraGranted;
  if (id === "overlay") return status.overlayGranted;
  if (id === "alarms") return status.exactAlarmsGranted;
  return status.batteryExempt;
}

function waitForReturn(): Promise<void> {
  return new Promise((resolve) => {
    let left = document.visibilityState !== "visible";
    const finish = () => {
      if (document.visibilityState !== "visible") {
        left = true;
        return;
      }
      if (!left) return;
      cleanup();
      resolve();
    };
    const cleanup = () => {
      document.removeEventListener("visibilitychange", finish);
      window.removeEventListener("focus", finish);
      window.clearTimeout(fallback);
    };
    document.addEventListener("visibilitychange", finish);
    window.addEventListener("focus", finish);
    const fallback = window.setTimeout(() => {
      if (!left) {
        cleanup();
        resolve();
      }
    }, 2500);
  });
}

async function runStep(id: StepId): Promise<OverlayStatus> {
  if (id === "notifications") return requestNotificationPermission();
  if (id === "mic") return requestMicPermission();
  if (id === "camera") return requestCameraPermission();
  if (id === "overlay") {
    const pending = requestOverlayPermission();
    await waitForReturn();
    await pending.catch(() => undefined);
    return overlayStatus();
  }
  if (id === "alarms") {
    const pending = requestExactAlarmPermission();
    await waitForReturn();
    await pending.catch(() => undefined);
    return overlayStatus();
  }
  const pending = requestBatteryExemption();
  await waitForReturn();
  await pending.catch(() => undefined);
  return overlayStatus();
}

export function PermissionWizard({
  settings,
  onSettings,
  onDone,
}: {
  settings: AppSettings;
  onSettings: (next: AppSettings) => void;
  onDone: () => void;
}) {
  const [started, setStarted] = useState(false);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<OverlayStatus | null>(null);
  const [done, setDone] = useState(false);
  const [note, setNote] = useState("Saathi will ask for each permission in turn.");

  useEffect(() => {
    if (!started || done) return;
    let cancelled = false;
    const step = STEPS[index];
    if (!step) {
      setDone(true);
      return;
    }
    setNote(`Asking for ${step.title.toLowerCase()}…`);
    void (async () => {
      try {
        const current = await overlayStatus();
        if (cancelled) return;
        const next = granted(current, step.id) ? current : await runStep(step.id);
        if (cancelled) return;
        setStatus(next);
        if (step.id === "overlay" && next.overlayGranted) {
          onSettings({ ...settings, overlayEnabled: true });
          await startOverlay({ ...settings, overlayEnabled: true }).catch(() => undefined);
        }
      } catch {
        if (!cancelled) setStatus(await overlayStatus().catch(() => null));
      }
      if (cancelled) return;
      if (index + 1 >= STEPS.length) setDone(true);
      else setIndex((value) => value + 1);
    })();
    return () => {
      cancelled = true;
    };
  }, [started, index, done]);

  function finish() {
    markPermissionsOnboarded();
    onDone();
  }

  if (!isNativeApp()) {
    return (
      <div className="phone-sheet permission-sheet">
        <Logo name="Saathi" size={56} />
        <h1>Welcome to Saathi</h1>
        <p className="muted">Phone permissions are requested in the Android app. This browser can continue to sign-in.</p>
        <button className="primary" onClick={finish}>Continue</button>
      </div>
    );
  }

  const step = STEPS[Math.min(index, STEPS.length - 1)];
  return (
    <div className="phone-sheet permission-sheet">
      <Logo name="Saathi" size={56} />
      <h1>Welcome to Saathi</h1>
      {!started && (
        <>
          <p className="muted">Before sign-in, Saathi asks for the phone permissions it needs. You can skip any of them and grant them later in Settings.</p>
          <button className="primary" onClick={() => setStarted(true)}>Start</button>
        </>
      )}
      {started && !done && step && (
        <div className="settings-card permission-card">
          <p className="settings-kicker">{index + 1} of {STEPS.length}</p>
          <strong>{step.title}</strong>
          <p className="muted">{step.reason}</p>
          <p className="hint">{note}</p>
          <button onClick={() => {
            if (index + 1 >= STEPS.length) setDone(true);
            else setIndex((value) => value + 1);
          }}>Skip</button>
        </div>
      )}
      {done && (
        <>
          <div className="settings-card">
            {STEPS.map((item) => (
              <div key={item.id} className="settings-row">
                <span>
                  <strong>{item.title}</strong>
                  <em>{granted(status, item.id) ? "Allowed" : "Not allowed"}</em>
                </span>
              </div>
            ))}
          </div>
          <button className="primary" onClick={finish}>Continue</button>
        </>
      )}
    </div>
  );
}

export function PermissionSettings({
  settings,
  onSettings,
  onClose,
}: {
  settings: AppSettings;
  onSettings: (next: AppSettings) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<OverlayStatus | null>(null);

  async function refresh() {
    setStatus(await overlayStatus());
  }

  useEffect(() => {
    void refresh();
    const onResume = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onResume);
    window.addEventListener("focus", onResume);
    return () => {
      document.removeEventListener("visibilitychange", onResume);
      window.removeEventListener("focus", onResume);
    };
  }, []);

  async function allow(id: StepId) {
    const next = await runStep(id).catch(() => overlayStatus());
    setStatus(next);
    if (id === "overlay" && next.overlayGranted) {
      onSettings({ ...settings, overlayEnabled: true });
      await startOverlay({ ...settings, overlayEnabled: true }).catch(() => undefined);
    }
  }

  return (
    <div className="phone-sheet permission-sheet">
      <button className="round-btn sheet-close" onClick={onClose} aria-label="Close">×</button>
      <h1>Permissions</h1>
      <p className="muted">Grant anything you skipped on first launch. Denied items stay optional.</p>
      <div className="settings-card">
        {STEPS.map((item) => (
          <div key={item.id} className="settings-row permission-row">
            <span>
              <strong>{item.title}</strong>
              <em>{item.reason}</em>
              <em>{granted(status, item.id) ? "Allowed" : "Not allowed"}</em>
            </span>
            <button onClick={() => void allow(item.id)}>Allow</button>
          </div>
        ))}
      </div>
      <button onClick={() => void openAppSettings()}>Open settings</button>
    </div>
  );
}

export function PermissionBanner({
  onOpen,
  onDismiss,
}: {
  onOpen: () => void;
  onDismiss: () => void;
}) {
  return (
    <div className="permission-banner" role="status">
      <span>Overlay or notifications are still off. Helpers and reminders need them.</span>
      <button className="primary" onClick={onOpen}>Allow</button>
      <button onClick={onDismiss}>Dismiss</button>
    </div>
  );
}

const BANNER_KEY = "saathi.permissions.criticalBanner.v1";

export function criticalBannerSeen(): boolean {
  return localStorage.getItem(BANNER_KEY) === "1";
}

export function markCriticalBannerSeen(): void {
  localStorage.setItem(BANNER_KEY, "1");
}
