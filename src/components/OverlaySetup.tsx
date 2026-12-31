import { useEffect, useState } from "react";
import { t } from "../lib/i18n";
import { collectDiagnostics } from "../lib/diagnostics";
import {
  isNativeApp,
  overlayStatus,
  requestMicPermission,
  requestNotificationPermission,
  requestOverlayPermission,
  startOverlay,
  stopOverlay,
  type OverlayStatus,
} from "../lib/native";
import type { AppSettings } from "../types";

export function OverlaySetup({ settings, onChange }: { settings: AppSettings; onChange: (next: AppSettings) => void }) {
  const [status, setStatus] = useState<OverlayStatus | null>(null);
  const [note, setNote] = useState("");
  const [crashLog, setCrashLog] = useState("");

  async function refresh() {
    setStatus(await overlayStatus());
    const report = await collectDiagnostics().catch(() => null);
    setCrashLog(report?.crashLog || "");
  }

  useEffect(() => {
    void refresh();
  }, []);

  async function run(action: () => Promise<OverlayStatus | void>, ok: string) {
    try {
      const next = await action();
      if (next) setStatus(next);
      else await refresh();
      setNote(ok);
    } catch (err) {
      setNote(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="page">
      <h1>{t(settings.uiLang, "overlaySetup")}</h1>
      <p className="guide-progress">Floating helper: {status?.running && status.overlayGranted ? "On" : status && !status.overlayGranted ? "Needs permission" : "Off"}</p>
      <p>{t(settings.uiLang, "overlaySetupBody")}</p>
      {!isNativeApp() && <p className="hint">{t(settings.uiLang, "overlayNativeOnly")}</p>}
      <section className="card">
        <ol className="steps">
          <li>Install the Saathi APK from the GitHub Release.</li>
          <li>Allow install from this source if Android asks.</li>
          <li>Grant Display over other apps so helpers can walk on top of WhatsApp, Chrome, and the home screen.</li>
          <li>Allow notifications so the overlay service can stay alive with a quiet persistent notice.</li>
          <li>Allow the microphone if you want to talk from the floating chat bubble.</li>
        </ol>
        <button onClick={() => void run(() => requestOverlayPermission(), t(settings.uiLang, "grantOverlay"))}>{t(settings.uiLang, "grantOverlay")}</button>
        <button onClick={() => void run(() => requestNotificationPermission(), t(settings.uiLang, "grantNotify"))}>{t(settings.uiLang, "grantNotify")}</button>
        <button onClick={() => void run(() => requestMicPermission(), t(settings.uiLang, "grantMic"))}>{t(settings.uiLang, "grantMic")}</button>
        <button
          className="primary"
          onClick={() =>
            void run(async () => {
              const next = await startOverlay(settings);
              onChange({ ...settings, overlayEnabled: true });
              return next;
            }, t(settings.uiLang, "overlayRunning"))
          }
        >
          {t(settings.uiLang, "startOverlay")}
        </button>
        <button
          onClick={() =>
            void run(async () => {
              const next = await stopOverlay();
              onChange({ ...settings, overlayEnabled: false });
              return next;
            }, t(settings.uiLang, "overlayStopped"))
          }
        >
          {t(settings.uiLang, "stopOverlay")}
        </button>
        <button onClick={() => { location.hash = "#/chat"; localStorage.setItem("saathi.draft", "How do I fix the Saathi floating helper on this phone?"); window.dispatchEvent(new Event("saathi-draft")); }}>Fix a problem</button>
        <p className="hint">{note}</p>
        {crashLog && (
          <details className="error-details">
            <summary>Crash log</summary>
            <pre>{crashLog}</pre>
          </details>
        )}
        {status && (
          <p className="muted">
            Overlay {status.overlayGranted ? "granted" : "needed"} · Notifications {status.notificationsGranted ? "granted" : "needed"} · Mic{" "}
            {status.micGranted ? "granted" : "needed"} · {status.running ? "running" : "stopped"}
          </p>
        )}
      </section>
    </div>
  );
}
