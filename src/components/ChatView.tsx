import { useEffect, useMemo, useRef, useState } from "react";
import { sendGmailDraft } from "../connectors/registry";
import { deleteChat, listChats, saveChat } from "../lib/db";
import { dispatchWorkflow, loadJobs, saveJobs } from "../lib/github";
import { uid } from "../lib/ids";
import { getSpeechRecognition, recordUntilStop, speakText, speechSupported, stopSpeaking, transcribeFallback } from "../lib/voice";
import { detectLanguage, languageInstruction, voiceLangFor } from "../lib/language";
import { greetingKey, rememberDetected, t } from "../lib/i18n";
import { helperById, parseMentions } from "../mascots/cast";
import { Avatar } from "../mascots/Avatar";
import { runChat } from "../providers";
import { addLibraryFile, getLibraryBlob, type LibraryFile } from "../lib/library";
import { loadProfile, pendingProposals, saveProfile } from "../lib/profile";
import { ensureNotifyPermission, loadTodos, parseReminder, saveTodos } from "../lib/notes";
import { scheduleNativeAlarm } from "../lib/native";
import type { AppSettings, ChatMessage, ChatThread, ImagePart } from "../types";
import { Markdown } from "./Markdown";
import { Switcher } from "./Switcher";
import { TalkMode } from "./TalkMode";

export function ChatView({
  settings,
  onSettings,
  draftPrompt,
  onDraftConsumed,
  libraryAttach,
  onLibraryConsumed,
}: {
  settings: AppSettings;
  onSettings: (next: AppSettings) => void;
  draftPrompt: string;
  onDraftConsumed: () => void;
  libraryAttach?: LibraryFile | null;
  onLibraryConsumed?: () => void;
}) {
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [input, setInput] = useState("");
  const [images, setImages] = useState<ImagePart[]>([]);
  const [attachments, setAttachments] = useState<{ name: string; mimeType: string; libraryId?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [background, setBackground] = useState(false);
  const [agentJob, setAgentJob] = useState(false);
  const [sidebar, setSidebar] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState<string>("");
  const [talk, setTalk] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const [proposals, setProposals] = useState(() => pendingProposals());

  useEffect(() => {
    const refresh = () => setProposals(pendingProposals());
    window.addEventListener("lumen-profile", refresh);
    return () => window.removeEventListener("lumen-profile", refresh);
  }, []);

  const active = chats.find((c) => c.id === activeId);
  const helper = helperById(settings.activeHelper);

  useEffect(() => {
    listChats().then((rows) => {
      setChats(rows);
      if (rows[0]) setActiveId(rows[0].id);
    });
  }, []);

  useEffect(() => {
    if (draftPrompt) {
      setInput(draftPrompt);
      onDraftConsumed();
    }
  }, [draftPrompt, onDraftConsumed]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [active?.messages.length, busy]);

  const greeting = useMemo(() => {
    const hour = Number(new Intl.DateTimeFormat("en-IN", { hour: "numeric", hour12: false, timeZone: "Asia/Kolkata" }).format(new Date()));
    return t(settings.uiLang, greetingKey(hour));
  }, [settings.uiLang]);

  async function refresh(next: ChatThread) {
    await saveChat(next);
    setChats((rows) => [next, ...rows.filter((r) => r.id !== next.id)].sort((a, b) => b.updatedAt - a.updatedAt));
    setActiveId(next.id);
  }

  async function newChat() {
    const chat: ChatThread = { id: uid("chat"), title: "New chat", createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
    await refresh(chat);
    setSidebar(false);
  }

  async function removeChat(id: string) {
    await deleteChat(id);
    const rows = chats.filter((c) => c.id !== id);
    setChats(rows);
    setActiveId(rows[0]?.id || "");
  }

  async function onPickFile(file: File) {
    const stored = await addLibraryFile(file, {
      name: file.name,
      folder: file.type.startsWith("audio/") ? "Voice" : "Chat",
      mimeType: file.type,
      source: file.type.startsWith("audio/") ? "voice" : "chat",
    });
    if (file.type.startsWith("image/")) {
      const dataUrl = await readFile(file);
      setImages((prev) => [...prev, { mimeType: file.type || "image/jpeg", dataUrl, name: file.name }]);
      return;
    }
    const text = file.type.startsWith("text/") || /\.(md|txt|json|csv)$/i.test(file.name) ? await file.text() : "";
    setAttachments((prev) => [...prev, { name: file.name, mimeType: file.type || "application/octet-stream", libraryId: stored.id }]);
    setInput((prev) => `${prev}${prev ? "\n" : ""}Attached file: ${file.name}${text ? `\n${text.slice(0, 4000)}` : ""}`);
  }

  useEffect(() => {
    if (!libraryAttach) return;
    void getLibraryBlob(libraryAttach.id).then(async (blob) => {
      if (!blob) return;
      if (libraryAttach.mimeType.startsWith("image/")) {
        const dataUrl = await readFile(new File([blob], libraryAttach.name, { type: libraryAttach.mimeType }));
        setImages((prev) => [...prev, { mimeType: libraryAttach.mimeType, dataUrl, name: libraryAttach.name }]);
      } else {
        const text = libraryAttach.mimeType.startsWith("text/") || /\.(md|txt|json|csv)$/i.test(libraryAttach.name) ? await blob.text() : "";
        setAttachments((prev) => [...prev, { name: libraryAttach.name, mimeType: libraryAttach.mimeType, libraryId: libraryAttach.id }]);
        setInput((prev) => `${prev}${prev ? "\n" : ""}Attached library file: ${libraryAttach.name}${text ? `\n${text.slice(0, 4000)}` : ""}`);
      }
      onLibraryConsumed?.();
    });
  }, [libraryAttach, onLibraryConsumed]);

  async function send(forced?: string): Promise<string> {
    const text = (forced ?? input).trim();
    if ((!text && !images.length && !attachments.length) || busy) return "";
    const reminder = settings.connectors.notes ? parseReminder(text) : null;
    if (reminder && !images.length) {
      const item = { id: uid("todo"), text: reminder.title, dueAt: reminder.dueAt.toISOString(), done: false, kind: "todo" as const };
      saveTodos([item, ...loadTodos()]);
      await ensureNotifyPermission();
      await scheduleNativeAlarm(item.id, item.text, item.dueAt!);
    }
    let chat = active;
    if (!chat) {
      chat = { id: uid("chat"), title: text.slice(0, 42) || "New chat", createdAt: Date.now(), updatedAt: Date.now(), messages: [] };
    }
    const userMsg: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: text,
      createdAt: Date.now(),
      images: images.length ? images : undefined,
      attachments: attachments.length ? attachments : undefined,
    };
    const mentions = parseMentions(text);
    const leaders = mentions.length ? mentions : [helper];
    chat = {
      ...chat,
      title: chat.messages.length ? chat.title : text.slice(0, 42) || "New chat",
      updatedAt: Date.now(),
      messages: [...chat.messages, userMsg],
    };
    if (!forced) setInput("");
    setImages([]);
    setAttachments([]);
    await refresh(chat);

    if (background && !forced) {
      await queueBackground(text, agentJob);
      return "";
    }

    setBusy(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let lastText = "";
    try {
      let history = chat.messages;
      let handoff = "";
      for (const lead of leaders) {
        const assistant: ChatMessage = {
          id: uid("msg"),
          role: "assistant",
          content: "",
          createdAt: Date.now(),
          persona: lead.id,
        };
        chat = { ...chat, messages: [...chat.messages, assistant], updatedAt: Date.now() };
        await refresh(chat);
        const detected = detectLanguage(text);
        rememberDetected(detected);
        if (settings.uiLang === "auto") onSettings({ ...settings, voiceLang: voiceLangFor(detected) });
        const system = `${settings.systemPrompt}\n\n${lead.system}\nThe active assistant for this turn is ${lead.name}. You may use every enabled connector.\n${languageInstruction(detected)}`;
        const promptMessages = handoff
          ? [...history, { id: uid("msg"), role: "user" as const, content: `Continue from the previous helper:\n${handoff}\n\nOriginal request: ${text}`, createdAt: Date.now() }]
          : history;
        const result = await runChat({
          settings,
          messages: promptMessages,
          system,
          handlers: {
            signal: controller.signal,
            onText: (chunk) => {
              assistant.content += chunk;
              chat = { ...chat!, messages: chat!.messages.map((m) => (m.id === assistant.id ? { ...assistant } : m)), updatedAt: Date.now() };
              setChats((rows) => rows.map((r) => (r.id === chat!.id ? chat! : r)));
            },
            onSources: (sources) => {
              assistant.sources = sources;
            },
          },
        });
        assistant.content = result.text || assistant.content;
        assistant.tools = result.tools;
        assistant.sources = result.sources;
        assistant.pendingDraft = result.draft;
        chat = { ...chat, messages: chat.messages.map((m) => (m.id === assistant.id ? assistant : m)), updatedAt: Date.now() };
        await refresh(chat);
        history = chat.messages;
        handoff = assistant.content;
        lastText = assistant.content;
        if (settings.autoSpeak && !forced) {
          setSpeakingId(assistant.id);
          await speakText(assistant.content, { ...settings, voiceLang: settings.uiLang === "auto" ? voiceLangFor(detected) : settings.voiceLang }, lead.id);
          setSpeakingId("");
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const fail: ChatMessage = { id: uid("msg"), role: "assistant", content: message, createdAt: Date.now(), error: true, persona: leaders[0].id };
      chat = { ...chat, messages: [...chat.messages.filter((m) => m.content || m.role === "user"), fail], updatedAt: Date.now() };
      await refresh(chat);
      lastText = message;
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
    return lastText;
  }

  async function queueBackground(prompt: string, agent: boolean) {
    try {
      const jobs = await loadJobs(settings);
      const job = {
        id: uid("job"),
        kind: agent ? ("agent" as const) : ("prompt" as const),
        title: prompt.slice(0, 60),
        prompt,
        status: "queued" as const,
        createdAt: new Date().toISOString(),
        provider: settings.provider === "demo" ? "gemini" : settings.provider,
        model: settings.customModel || settings.models[settings.provider === "local" || settings.provider === "demo" ? "gemini" : settings.provider],
      };
      jobs.jobs.unshift(job);
      await saveJobs(settings, jobs);
      await dispatchWorkflow(settings, "worker.yml", { job_id: job.id });
      const note: ChatMessage = {
        id: uid("msg"),
        role: "assistant",
        persona: helper.id,
        content: `${helper.name} queued a background ${agent ? "agent " : ""}job. Open Activity to watch it. GitHub can take a few minutes to start.`,
        createdAt: Date.now(),
      };
      const latest = (await listChats()).find((c) => c.id === chatId()) || active;
      if (latest) await refresh({ ...latest, messages: [...latest.messages, note], updatedAt: Date.now() });
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  function chatId() {
    return activeId;
  }

  async function confirmSend(message: ChatMessage) {
    if (!message.pendingDraft?.draftId) return;
    if (!confirm(t(settings.uiLang, "confirmSend"))) return;
    await sendGmailDraft(message.pendingDraft.draftId);
    alert(t(settings.uiLang, "sent"));
  }

  async function toggleMic() {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    setListening(true);
    try {
      if (speechSupported()) {
        const Ctor = getSpeechRecognition();
        if (Ctor) {
          const rec = new Ctor();
          rec.lang = settings.voiceLang;
          rec.interimResults = true;
          rec.continuous = false;
          recRef.current = rec;
          rec.onresult = (event) => {
            const last = event.results[event.results.length - 1];
            setInput(last?.[0]?.transcript || "");
          };
          rec.onend = () => setListening(false);
          rec.onerror = () => setListening(false);
          rec.start();
          return;
        }
      }
      const blob = await recordUntilStop(7000);
      await addLibraryFile(blob, { name: `voice-${Date.now()}.webm`, folder: "Voice", mimeType: blob.type || "audio/webm", source: "voice" });
      const text = await transcribeFallback(blob, settings);
      setInput(text);
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err));
    } finally {
      setListening(false);
    }
  }

  async function playMessage(message: ChatMessage) {
    if (speakingId === message.id) {
      stopSpeaking();
      setSpeakingId("");
      return;
    }
    setSpeakingId(message.id);
    await speakText(message.content, settings, message.persona);
    setSpeakingId("");
  }

  return (
    <div className="chat-layout">
      <aside className={`chat-side ${sidebar ? "open" : ""}`}>
        <button className="primary" onClick={newChat}>
          {t(settings.uiLang, "newChat")}
        </button>
        <div className="chat-list">
          {chats.map((chat) => (
            <div key={chat.id} className={`chat-item ${chat.id === activeId ? "on" : ""}`}>
              <button onClick={() => { setActiveId(chat.id); setSidebar(false); }}>{chat.title}</button>
              <button className="icon-btn" onClick={() => removeChat(chat.id)} aria-label={t(settings.uiLang, "deleteChat")}>
                ×
              </button>
            </div>
          ))}
        </div>
      </aside>
      <section className="chat-main">
        <header className="chat-top">
          <button className="icon-btn only-mobile" onClick={() => setSidebar((v) => !v)} aria-label="Chats">
            ☰
          </button>
          <div>
            <strong>{helper.name}</strong>
            <span className="muted"> {t(settings.uiLang, "helping")} {settings.displayName}</span>
          </div>
          <button onClick={() => setTalk(true)}>{t(settings.uiLang, "talk")}</button>
        </header>
        <Switcher activeId={settings.activeHelper} onPick={(id) => onSettings({ ...settings, activeHelper: id })} />
        <div className="messages">
          {proposals.length > 0 && (
            <div className="card">
              <strong>Remember this?</strong>
              {proposals.map((proposal) => (
                <div key={proposal.id} className="suggestion">
                  <p>{proposal.text}</p>
                  <div className="row-actions">
                    <button
                      className="primary"
                      onClick={() => {
                        const profile = loadProfile();
                        saveProfile({
                          ...profile,
                          memories: [{ id: proposal.id, text: proposal.text, share: "ai", createdAt: proposal.createdAt }, ...profile.memories],
                          proposals: profile.proposals.map((p) => (p.id === proposal.id ? { ...p, status: "approved" } : p)),
                        });
                      }}
                    >
                      Approve
                    </button>
                    <button
                      onClick={() => {
                        const profile = loadProfile();
                        saveProfile({
                          ...profile,
                          proposals: profile.proposals.map((p) => (p.id === proposal.id ? { ...p, status: "rejected" } : p)),
                        });
                      }}
                    >
                      No
                    </button>
                    <a href="#/about">Edit on About me</a>
                  </div>
                </div>
              ))}
            </div>
          )}
          {!active?.messages.length && (
            <div className="empty">
              <Avatar helper={helper} size={72} />
              <h2>
                {greeting}, {settings.displayName}
              </h2>
              <p>{t(settings.uiLang, "emptyHint", { name: helper.name })}</p>
            </div>
          )}
          {active?.messages.map((message) => {
            const persona = helperById(message.persona);
            return (
              <article key={message.id} className={`bubble ${message.role} ${message.error ? "error" : ""}`}>
                {message.role === "assistant" && (
                  <div className="who">
                    <Avatar helper={persona} size={22} />
                    <span>{persona.name}</span>
                    <button className="icon-btn" onClick={() => playMessage(message)} aria-label="Play or stop speech">
                      {speakingId === message.id ? "■" : "▶"}
                    </button>
                  </div>
                )}
                {message.images?.map((img) => (
                  <img key={img.dataUrl.slice(0, 40)} src={img.dataUrl} alt={img.name || "attachment"} className="attach" />
                ))}
                {message.attachments?.map((file) => (
                  <span key={file.libraryId || file.name} className="attach-chip">{file.name}</span>
                ))}
                {message.role === "assistant" ? <Markdown text={message.content || (busy ? "…" : "")} /> : <p>{message.content}</p>}
                {message.tools?.map((tool) => (
                  <details key={tool.name + tool.result.slice(0, 12)} className="tool">
                    <summary>{tool.name}</summary>
                    <pre>{tool.result}</pre>
                  </details>
                ))}
                {message.sources?.length ? (
                  <ul className="sources">
                    {message.sources.map((s) => (
                      <li key={s.url}>
                        <a href={s.url} target="_blank" rel="noreferrer">
                          {s.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : null}
                {message.pendingDraft && (
                  <div className="draft-card">
                    <strong>{t(settings.uiLang, "gmailDraft")}</strong>
                    <p>
                      To: {message.pendingDraft.to}
                      <br />
                      {message.pendingDraft.subject}
                    </p>
                    <button className="primary" onClick={() => confirmSend(message)}>
                      {t(settings.uiLang, "sendDraft")}
                    </button>
                  </div>
                )}
              </article>
            );
          })}
          <div ref={endRef} />
        </div>
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {images.length > 0 && <div className="muted">{t(settings.uiLang, "imagesAttached", { n: images.length })}</div>}
          {attachments.map((file) => (
            <span key={file.libraryId || file.name} className="attach-chip">{file.name}</span>
          ))}
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t(settings.uiLang, "placeholder", { name: helper.name })}
            rows={2}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
          />
          <div className="composer-row">
            <input ref={fileRef} type="file" accept="image/*,.pdf,.txt,.md,.json,.csv,audio/*" hidden onChange={(e) => e.target.files?.[0] && onPickFile(e.target.files[0])} />
            <button type="button" onClick={() => fileRef.current?.click()}>
              Attach
            </button>
            <a href="#/library">Library</a>
            <button type="button" className={listening ? "primary" : ""} onClick={() => void toggleMic()}>
              {listening ? t(settings.uiLang, "listening") : t(settings.uiLang, "mic")}
            </button>
            <select value={settings.voiceLang} onChange={(e) => onSettings({ ...settings, voiceLang: e.target.value as AppSettings["voiceLang"] })}>
              <option value="en-IN">English (India)</option>
              <option value="hi-IN">Hindi</option>
              <option value="gu-IN">Gujarati</option>
            </select>
            <label className="check">
              <input type="checkbox" checked={background} onChange={(e) => setBackground(e.target.checked)} />
              {t(settings.uiLang, "background")}
            </label>
            {background && (
              <label className="check">
                <input type="checkbox" checked={agentJob} onChange={(e) => setAgentJob(e.target.checked)} />
                {t(settings.uiLang, "agentJob")}
              </label>
            )}
            {busy ? (
              <button type="button" onClick={() => abortRef.current?.abort()}>
                {t(settings.uiLang, "stop")}
              </button>
            ) : (
              <button className="primary" type="submit">
                {t(settings.uiLang, "send")}
              </button>
            )}
          </div>
        </form>
      </section>
      {talk && <TalkMode settings={settings} onClose={() => { setTalk(false); stopSpeaking(); }} onAsk={(text) => send(text)} />}
    </div>
  );
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
