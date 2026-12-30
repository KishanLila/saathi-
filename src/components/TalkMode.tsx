import { useEffect, useRef, useState } from "react";
import { getSpeechRecognition, speakText, speechSupported, stopSpeaking, transcribeFallback, recordUntilStop } from "../lib/voice";
import { Avatar } from "../mascots/Avatar";
import { helperById } from "../mascots/cast";
import { setCharacterPresence } from "../mascots/presence";
import { t } from "../lib/i18n";
import type { AppSettings } from "../types";

export function TalkMode({
  settings,
  onClose,
  onAsk,
}: {
  settings: AppSettings;
  onClose: () => void;
  onAsk: (text: string) => Promise<string>;
}) {
  const helper = helperById(settings.activeHelper);
  const [phase, setPhase] = useState<"idle" | "listen" | "think" | "speak">("idle");
  const talkMood = phase === "listen" ? "listen" : phase === "think" ? "think" : phase === "speak" ? "talk" : "idle";
  useEffect(() => {
    setCharacterPresence({ mood: talkMood, helperId: helper.id });
  }, [talkMood, helper.id]);
  const [heard, setHeard] = useState("");
  const [reply, setReply] = useState("");
  const stopRef = useRef(false);
  const recRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    document.documentElement.classList.add("talk-open");
    return () => document.documentElement.classList.remove("talk-open");
  }, []);

  useEffect(() => {
    stopRef.current = false;
    void loop();
    return () => {
      stopRef.current = true;
      recRef.current?.stop();
      stopSpeaking();
    };
    // start once
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function listenOnce(): Promise<string> {
    setPhase("listen");
    if (speechSupported()) {
      const Ctor = getSpeechRecognition();
      if (Ctor) {
        return new Promise((resolve) => {
          const rec = new Ctor();
          rec.lang = settings.voiceLang;
          rec.interimResults = true;
          rec.continuous = false;
          recRef.current = rec;
          let finalText = "";
          rec.onresult = (event) => {
            const last = event.results[event.results.length - 1];
            const text = last?.[0]?.transcript || "";
            setHeard(text);
            if (last?.isFinal) finalText = text;
          };
          rec.onerror = () => resolve(finalText);
          rec.onend = () => resolve(finalText);
          rec.start();
        });
      }
    }
    const blob = await recordUntilStop(7000);
    return transcribeFallback(blob, settings);
  }

  async function loop() {
    while (!stopRef.current) {
      const text = (await listenOnce()).trim();
      if (stopRef.current) break;
      if (!text) continue;
      setHeard(text);
      setPhase("think");
      const answer = await onAsk(text);
      if (stopRef.current) break;
      setReply(answer);
      setPhase("speak");
      await speakText(answer, settings, helper.id);
    }
  }

  function interrupt() {
    recRef.current?.stop();
    stopSpeaking();
    setPhase("idle");
  }

  return (
    <div className={`talk-mode ${phase}`} onClick={interrupt}>
      <button className="icon-btn talk-close" onClick={onClose} aria-label="Close talk mode">
        ×
      </button>
      <div className={`talk-avatar ${phase}`}>
        <Avatar helper={helper} size={180} mood={talkMood} lite={settings.lite2d} />
        <div className="mouth" />
      </div>
      <h2>{helper.name}</h2>
      <p className="talk-phase">
        {phase === "listen" && t(settings.uiLang, "listening")}
        {phase === "think" && t(settings.uiLang, "thinking")}
        {phase === "speak" && t(settings.uiLang, "speaking")}
        {phase === "idle" && t(settings.uiLang, "interrupt")}
      </p>
      {heard && <p className="talk-heard">{t(settings.uiLang, "youSaid")}: {heard}</p>}
      {reply && <p className="talk-reply">{reply}</p>}
      <p className="hint">{t(settings.uiLang, "talkHint")}</p>
    </div>
  );
}
