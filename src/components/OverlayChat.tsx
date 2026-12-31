import { useEffect, useRef, useState } from "react";
import { t } from "../lib/i18n";
import { detectLanguage, languageInstruction, voiceLangFor } from "../lib/language";
import { rememberDetected } from "../lib/i18n";
import { getSpeechRecognition, speakText, speechSupported, transcribeFallback, recordUntilStop } from "../lib/voice";
import { HELPERS, helperById, migrateCharacterId } from "../mascots/cast";
import { Avatar } from "../mascots/Avatar";
import { ListenCard, useMicLevels } from "./ListenCard";
import { GuideCard } from "./GuideCard";
import { runChat } from "../providers";
import { captureScreen, isNativeApp } from "../lib/native";
import { listChats, saveChat } from "../lib/db";
import { storeChatSummary } from "../lib/memory";
import { uid } from "../lib/ids";
import { friendlyError } from "../lib/friendlyError";
import { setCharacterPresence } from "../mascots/presence";
import { doneExpression } from "../mascots/expressions";
import { isDesktopApp, openMainWindow } from "../lib/desktop";
import { loadSettings, saveSettings } from "../lib/settings";
import { syncAccount } from "../lib/sync";
import type { AppSettings, ChatMessage, ChatThread } from "../types";
import { Markdown } from "./Markdown";

function stamp(ms: number): string {
  return new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
}

function quickKey(helperId: string): string {
  return `saathi.quickChat.${helperId}`;
}

export function OverlayChat({
  settings,
  onSettings,
}: {
  settings: AppSettings;
  onSettings?: (next: AppSettings) => void;
}) {
  const rawHelper = location.hash.split("/")[2] || "";
  const hashHelper = rawHelper ? migrateCharacterId(rawHelper) : "";
  const [helperId, setHelperId] = useState(hashHelper || settings.activeHelper || "raja");
  const helper = helperById(helperId);
  const [chat, setChat] = useState<ChatThread | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const micLevels = useMicLevels(listening);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const [shot, setShot] = useState("");
  const [details, setDetails] = useState("");
  const endRef = useRef<HTMLDivElement | null>(null);

  async function loadChat(id: string) {
    const rows = await listChats();
    const savedId = localStorage.getItem(quickKey(id)) || "";
    const existing = rows.find((row) => row.id === savedId) || rows.find((row) => row.id === `quick-${id}`);
    if (existing) {
      setChat(existing);
      return existing;
    }
    const fresh: ChatThread = {
      id: `quick-${id}`,
      title: `Quick chat · ${helperById(id).name}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      botId: settings.activeBotId || "saathi",
    };
    await saveChat(fresh);
    localStorage.setItem(quickKey(id), fresh.id);
    setChat(fresh);
    return fresh;
  }

  useEffect(() => {
    void loadChat(helperId);
  }, [helperId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [chat?.messages.length, busy]);

  function choose(id: string) {
    const next = { ...loadSettings(), activeHelper: id };
    saveSettings(next);
    onSettings?.(next);
    window.dispatchEvent(new Event("saathi-settings"));
    setHelperId(id);
  }

  async function newChat() {
    const fresh: ChatThread = {
      id: uid("chat"),
      title: `Quick chat · ${helper.name}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      botId: settings.activeBotId || "saathi",
    };
    await saveChat(fresh);
    localStorage.setItem(quickKey(helperId), fresh.id);
    setChat(fresh);
  }

  async function openInApp() {
    if (!chat) return;
    localStorage.setItem("saathi.openChat", chat.id);
    if (isDesktopApp()) await openMainWindow(`#/chat`);
    else location.hash = "#/chat";
  }

  async function ask(text: string) {
    const prompt = text.trim();
    if (!prompt || busy) return;
    setBusy(true);
    setDetails("");
    setCharacterPresence({ mood: "think", helperId });
    const current = chat || (await loadChat(helperId));
    const detected = detectLanguage(prompt);
    rememberDetected(detected);
    const user: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: shot ? `From screen. ${prompt}` : prompt,
      createdAt: Date.now(),
      images: shot ? [{ mimeType: "image/png", dataUrl: shot, name: "screen.png" }] : undefined,
    };
    const pending: ChatThread = { ...current, messages: [...current.messages, user], updatedAt: Date.now() };
    setChat(pending);
    await saveChat(pending);
    try {
      const live = loadSettings();
      const active = helperById(helperId);
      const result = await runChat({
        settings: live,
        messages: pending.messages,
        system: `${live.systemPrompt}\n\n${active.system}\nThe active assistant for this turn is ${active.name}.\n${languageInstruction(detected)}`,
        handlers: { onText: () => undefined },
        forceGuide: /i'?m stuck|make it step by step/i.test(prompt),
      });
      const answer: ChatMessage = {
        id: uid("msg"),
        role: "assistant",
        content: result.text || "",
        createdAt: Date.now(),
        persona: active.id,
        tools: result.tools,
        sources: result.sources,
        providerContents: result.providerContents,
        providerToolCalls: result.providerToolCalls,
        providerMessages: result.providerMessages,
        guide: result.guide,
      };
      if (result.guide) answer.content = result.guide.title;
      const next = { ...pending, messages: [...pending.messages, answer], updatedAt: Date.now(), title: pending.title || `Quick chat · ${active.name}` };
      setChat(next);
      await saveChat(next);
      if (live.chatHistoryRecall) storeChatSummary(next);
      if (live.githubToken && live.resultsPassphrase) void syncAccount(live, live.resultsPassphrase).catch(() => undefined);
      setCharacterPresence({ mood: "happy", cue: doneExpression(active.id), helperId: active.id });
      if (live.autoSpeak) {
        setCharacterPresence({ mood: "talk", helperId: active.id });
        await speakText(answer.content, { ...live, voiceLang: live.uiLang === "auto" ? voiceLangFor(detected) : live.voiceLang }, active.id);
      }
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      setCharacterPresence({ mood: "sad", helperId });
      setDetails(raw);
      const fail: ChatMessage = { id: uid("msg"), role: "assistant", content: friendlyError(raw), errorDetail: raw, error: true, createdAt: Date.now(), persona: helperId };
      const next = { ...pending, messages: [...pending.messages, fail], updatedAt: Date.now() };
      setChat(next);
      await saveChat(next);
    } finally {
      setBusy(false);
      setShot("");
      setInput("");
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
            recRef.current = rec;
            rec.onresult = (event) => {
              const text = event.results[0]?.[0]?.transcript || "";
              setInput(text);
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

  const lastError = [...(chat?.messages || [])].reverse().find((message) => message.error);

  return (
    <div className="overlay-chat">
      <div className="overlay-switcher" role="listbox" aria-label="Switch character">
        {HELPERS.map((item) => (
          <button key={item.id} className={item.id === helperId ? "on" : ""} onClick={() => choose(item.id)} aria-label={item.name}>
            <Avatar helper={item} size={36} lite />
            <span>{item.name}</span>
          </button>
        ))}
      </div>
      <header className="overlay-chat-head">
        <Avatar helper={helper} size={32} lite={settings.lite2d} />
        <strong>{helper.name}</strong>
        <button onClick={() => void newChat()}>New chat</button>
        <button onClick={() => void openInApp()}>Open in app</button>
      </header>
      <div className="overlay-chat-body">
        {(chat?.messages || []).map((message) => (
          <article key={message.id} className={`bubble ${message.role} ${message.error ? "error" : ""}`}>
            <p className="chat-stamp">{stamp(message.createdAt)}</p>
            {message.guide ? (
              <GuideCard
                guide={message.guide}
                settings={settings}
                onChange={(guide) => {
                  if (!chat) return;
                  const next = { ...chat, messages: chat.messages.map((row) => (row.id === message.id ? { ...row, guide } : row)), updatedAt: Date.now() };
                  setChat(next);
                  void saveChat(next);
                }}
                onStuck={(note, image) => {
                  if (image) setShot(image);
                  void ask(`I'm stuck on step ${message.guide!.index + 1} of "${message.guide!.title}". ${note} Please adapt the next steps.`);
                }}
              />
            ) : message.role === "assistant" ? <Markdown text={message.content} /> : <p>{message.content}</p>}
            {message.error && message.errorDetail && (
              <details className="error-details">
                <summary>Details</summary>
                <pre>{message.errorDetail}</pre>
              </details>
            )}
          </article>
        ))}
        {!chat?.messages.length && <p className="muted">{t(settings.uiLang, "quickChat")}</p>}
        {busy && <p className="muted">Thinking…</p>}
        {lastError && !busy && (
          <button className="primary" onClick={() => {
            const previous = [...(chat?.messages || [])].reverse().find((message) => message.role === "user");
            if (previous) void ask(previous.content);
          }}>Retry</button>
        )}
        <div ref={endRef} />
      </div>
      {listening ? (
        <ListenCard
          title={t(settings.uiLang, "listeningNow", { name: helper.name })}
          transcript={input}
          levels={micLevels}
          cancelLabel={t(settings.uiLang, "cancelListen")}
          sendLabel={t(settings.uiLang, "send")}
          onCancel={() => {
            recRef.current?.stop();
            setListening(false);
          }}
          onSend={() => {
            recRef.current?.stop();
            setListening(false);
            void ask(input);
          }}
        />
      ) : (
      <form
        className="overlay-chat-form"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(input);
        }}
      >
        <input value={input} onChange={(event) => setInput(event.target.value)} placeholder={t(settings.uiLang, "placeholder", { name: helper.name })} />
        <button type="button" onClick={() => void mic()}>{listening ? t(settings.uiLang, "listening") : t(settings.uiLang, "mic")}</button>
        <button type="button" onClick={() => {
          if (!isNativeApp()) {
            location.hash = "#/point-chat";
            return;
          }
          void captureScreen().then(setShot).catch((err) => setDetails(err instanceof Error ? err.message : String(err)));
        }}>Screen</button>
        <button className="primary" type="submit" disabled={busy}>{busy ? t(settings.uiLang, "thinking") : t(settings.uiLang, "send")}</button>
      </form>
      )}
      {details && !lastError && <p className="hint">{details}</p>}
    </div>
  );
}
