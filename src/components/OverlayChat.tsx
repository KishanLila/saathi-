import { useState } from "react";
import { t } from "../lib/i18n";
import { detectLanguage, languageInstruction, voiceLangFor } from "../lib/language";
import { rememberDetected } from "../lib/i18n";
import { getSpeechRecognition, speakText, speechSupported, transcribeFallback, recordUntilStop } from "../lib/voice";
import { helperById } from "../mascots/cast";
import { Avatar } from "../mascots/Avatar";
import { runChat } from "../providers";
import { captureScreen, isNativeApp } from "../lib/native";
import type { AppSettings, ChatMessage } from "../types";
import { Markdown } from "./Markdown";

export function OverlayChat({ settings }: { settings: AppSettings }) {
  const helper = helperById(settings.activeHelper);
  const [input, setInput] = useState("");
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [shot, setShot] = useState("");

  async function ask(text: string) {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setBusy(true);
    setReply("");
    const detected = detectLanguage(prompt);
    rememberDetected(detected);
    const messages: ChatMessage[] = [{ id: "u1", role: "user", content: shot ? `From Android screen. ${prompt}` : prompt, createdAt: Date.now(), images: shot ? [{ mimeType: "image/png", dataUrl: shot, name: "screen.png" }] : undefined }];
    try {
      const result = await runChat({
        settings,
        messages,
        system: `${settings.systemPrompt}\n\n${helper.system}\n${languageInstruction(detected)}`,
        handlers: { onText: (chunk) => setReply((prev) => prev + chunk) },
      });
      const answer = result.text || "";
      setReply(answer);
      if (settings.autoSpeak) {
        await speakText(answer, { ...settings, voiceLang: settings.uiLang === "auto" ? voiceLangFor(detected) : settings.voiceLang }, helper.id);
      }
    } catch (err) {
      setReply(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  async function mic() {
    setListening(true);
    try {
      if (speechSupported()) {
        const Ctor = getSpeechRecognition();
        if (Ctor) {
          const rec = new Ctor();
          rec.lang = settings.voiceLang;
          rec.interimResults = false;
          rec.continuous = false;
          await new Promise<void>((resolve) => {
            rec.onresult = (event) => {
              const text = event.results[0]?.[0]?.transcript || "";
              setInput(text);
              void ask(text);
            };
            rec.onend = () => resolve();
            rec.onerror = () => resolve();
            rec.start();
          });
          return;
        }
      }
      const blob = await recordUntilStop(6000);
      const text = await transcribeFallback(blob, settings);
      setInput(text);
      await ask(text);
    } finally {
      setListening(false);
    }
  }

  return (
    <div className="overlay-chat">
      <header className="overlay-chat-head">
        <Avatar helper={helper} size={36} lite={settings.lite2d} />
        <strong>{helper.name}</strong>
        <a href="#/chat">{t(settings.uiLang, "openApp")}</a>
      </header>
      <div className="overlay-chat-body">{reply ? <Markdown text={reply} /> : <p className="muted">{t(settings.uiLang, "quickChat")}</p>}</div>
      <form
        className="overlay-chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(input);
        }}
      >
        <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={t(settings.uiLang, "placeholder", { name: helper.name })} />
        <button type="button" onClick={() => void mic()}>
          {listening ? t(settings.uiLang, "listening") : t(settings.uiLang, "mic")}
        </button>
        <button type="button" onClick={() => {
          if (!isNativeApp()) {
            location.hash = "#/point-chat";
            return;
          }
          void captureScreen().then(setShot).catch((err) => setReply(err instanceof Error ? err.message : String(err)));
        }}>Screen</button>
        <button className="primary" type="submit" disabled={busy}>
          {busy ? t(settings.uiLang, "thinking") : t(settings.uiLang, "send")}
        </button>
      </form>
    </div>
  );
}
