import { useState } from "react";
import { captureDesktopScreen, isDesktopApp } from "../lib/desktop";
import { captureScreen, isNativeApp } from "../lib/native";
import { speakText } from "../lib/voice";
import { runChat } from "../providers";
import type { AppSettings } from "../types";

export function ScreenView({ settings }: { settings: AppSettings }) {
  const [shot, setShot] = useState("");
  const [answer, setAnswer] = useState("");
  const [status, setStatus] = useState("");

  if (!settings.connectors.screen) {
    return (
      <div className="page">
        <h1>Screen helper</h1>
        <p className="muted">Turn on Screen helper in Connectors.</p>
      </div>
    );
  }

  return (
    <div className="page">
      <h1>Screen helper</h1>
      <p className="muted">
        On the Android APK, Saathi asks for the system screen-capture permission each session. On the Windows app, the browser asks you to share a screen. It does not keep the screenshot unless you save it.
      </p>
      <section className="card">
        <button
          className="primary"
          onClick={() => {
            if (isNativeApp()) {
              setStatus("Waiting for the Android capture permission…");
              void captureScreen()
                .then((dataUrl) => {
                  setShot(dataUrl);
                  setStatus("Screen captured for this session.");
                })
                .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
              return;
            }
            if (isDesktopApp() || typeof navigator.mediaDevices?.getDisplayMedia === "function") {
              setStatus("Choose the screen you want to share…");
              void captureDesktopScreen()
                .then((dataUrl) => {
                  setShot(dataUrl);
                  setStatus("Screen captured for this session.");
                })
                .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
              return;
            }
            setStatus("Upload a screenshot on this device.");
          }}
        >
          Capture current screen
        </button>
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            const reader = new FileReader();
            reader.onload = () => setShot(String(reader.result || ""));
            reader.readAsDataURL(file);
          }}
        />
        {shot && <img src={shot} alt="Screen capture" style={{ maxWidth: "100%", borderRadius: 12 }} />}
        <button
          onClick={() => {
            if (!shot) return;
            setStatus("Reading the screen…");
            void runChat({
              settings,
              messages: [
                {
                  id: "screen1",
                  role: "user",
                  content: "Explain, translate, or summarise what is on this screen. Reply in the user's language.",
                  createdAt: Date.now(),
                  images: [{ mimeType: "image/jpeg", dataUrl: shot, name: "screen.jpg" }],
                },
              ],
              system: settings.systemPrompt,
              handlers: { onText: () => {} },
            })
              .then(async (result) => {
                setAnswer(result.text);
                setStatus("");
                if (settings.autoSpeak) await speakText(result.text, settings, settings.activeHelper);
              })
              .catch((err) => setStatus(err instanceof Error ? err.message : String(err)));
          }}
        >
          Explain this screen
        </button>
        {answer && <p>{answer}</p>}
        <p className="hint">{status}</p>
      </section>
    </div>
  );
}
