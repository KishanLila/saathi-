import { useEffect, useMemo, useRef, useState } from "react";
import { sendGmailDraft } from "../connectors/registry";
import { listChats, saveChat } from "../lib/db";
import { dispatchWorkflow, loadJobs, loadRoutines, saveJobs } from "../lib/github";
import { uid } from "../lib/ids";
import { getSpeechRecognition, recordUntilStop, speakText, speechSupported, stopSpeaking, transcribeFallback } from "../lib/voice";
import { detectLanguage, languageInstruction, voiceLangFor } from "../lib/language";
import { rememberDetected, t } from "../lib/i18n";
import { helperById, moodFromChat, parseMentions } from "../mascots/cast";
import { doneExpression, isKnowledgeQuestion } from "../mascots/expressions";
import { setCharacterPresence } from "../mascots/presence";
import { Avatar, BotFace } from "../mascots/Avatar";
import { HELPERS } from "../mascots/cast";
import { greetExpression } from "../mascots/expressions";
import { ListenCard, useMicLevels } from "./ListenCard";
import { runChat } from "../providers";
import { friendlyError } from "../lib/friendlyError";
import { addLibraryFile, getLibraryBlob, type LibraryFile } from "../lib/library";
import { loadSkillCache, saveSkillCache, slugify } from "../lib/skills";
import { loadProfile, pendingProposals, saveProfile } from "../lib/profile";
import { addMemory, deleteMemory, forgetMatching, maybeEmbed, parseForget, parseRemember, restoreMemories, storeChatSummary, updateMemory } from "../lib/memory";
import type { MemoryItem } from "../lib/profile";
import { ensureNotifyPermission, loadTodos, parseReminder, saveTodos } from "../lib/notes";
import { scheduleNativeAlarm } from "../lib/native";
import type { SaathiBot } from "../lib/bots";
import { extractHtmlPage, saveHtmlPage } from "../lib/pages";
import type { AppSettings, ChatMessage, ChatThread, ImagePart } from "../types";
import { Markdown } from "./Markdown";
import { GuideCard } from "./GuideCard";
import { wantsGuide } from "../lib/guide";
import { TalkMode } from "./TalkMode";

export function ChatView({
  settings,
  bot,
  bots = [],
  onSettings,
  draftPrompt,
  onDraftConsumed,
  libraryAttach,
  onLibraryConsumed,
  onOpenDetails,
  onOpenHistory,
  selectedChatId,
  onChatId,
}: {
  settings: AppSettings;
  bot?: SaathiBot;
  bots?: SaathiBot[];
  onSettings: (next: AppSettings) => void;
  draftPrompt: string;
  onDraftConsumed: () => void;
  libraryAttach?: LibraryFile | null;
  onLibraryConsumed?: () => void;
  onOpenDetails?: () => void;
  onOpenHistory?: () => void;
  selectedChatId?: string;
  onChatId?: (id: string) => void;
}) {
  const [chats, setChats] = useState<ChatThread[]>([]);
  const [activeId, setActiveId] = useState<string>("");
  const [input, setInput] = useState("");
  const [images, setImages] = useState<ImagePart[]>([]);
  const [attachments, setAttachments] = useState<{ name: string; mimeType: string; libraryId?: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [background, setBackground] = useState(false);
  const [agentJob, setAgentJob] = useState(false);
  const [listening, setListening] = useState(false);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const micLevels = useMicLevels(listening);
  const [speakingId, setSpeakingId] = useState<string>("");
  const [talk, setTalk] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const recRef = useRef<{ stop: () => void } | null>(null);
  const [proposals, setProposals] = useState(() => pendingProposals());
  const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
  const [memoryChip, setMemoryChip] = useState<{ id: string; text: string; kind: "saved" | "forgot"; removed?: MemoryItem[] } | null>(null);
  const [plusOpen, setPlusOpen] = useState(false);
  const [openMessage, setOpenMessage] = useState("");
  const forceGuideRef = useRef(false);
  const pendingShotRef = useRef<ImagePart | null>(null);
  const [mentionOpen, setMentionOpen] = useState(false);
  const [routineNames, setRoutineNames] = useState<string[]>([]);
  const botId = bot?.id || "saathi";
  const phone = typeof document !== "undefined" && document.documentElement.classList.contains("layout-phone");
  const chatSettings = useMemo(() => {
    if (!bot?.provider) return bot?.voiceLang ? { ...settings, voiceLang: bot.voiceLang } : settings;
    const next = { ...settings, provider: bot.provider, voiceLang: bot.voiceLang || settings.voiceLang };
    if (bot.model && bot.provider !== "demo" && bot.provider !== "local") {
      next.models = { ...settings.models, [bot.provider]: bot.model };
    }
    return next;
  }, [settings, bot]);

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo) return;
    void loadRoutines(settings).then((file) => setRoutineNames((file.routines || []).map((routine) => routine.name))).catch(() => {});
  }, [settings]);

  useEffect(() => {
    const refresh = () => setProposals(pendingProposals());
    window.addEventListener("lumen-profile", refresh);
    return () => window.removeEventListener("lumen-profile", refresh);
  }, []);

  const active = chats.find((c) => c.id === activeId);
  const helper = helperById(settings.activeHelper);
  const mood = listening ? "listening" : busy ? "thinking" : speakingId ? "working" : "";
  useEffect(() => {
    const knowledge = helper.id === "ullu" && isKnowledgeQuestion(input);
    setCharacterPresence({
      mood: listening ? "listen" : busy ? "think" : speakingId ? "talk" : "idle",
      helperId: helper.id,
      knowledge,
      cue: knowledge && (busy || Boolean(speakingId)) ? "glasses" : undefined,
    });
  }, [listening, busy, speakingId, helper.id, input]);
  const mentionQuery = input.match(/@([^\s@]*)$/)?.[1]?.toLowerCase() ?? null;
  const mentionItems = mentionQuery === null ? [] : [
    ...bots.map((item) => ({ id: item.id, label: item.name, kind: item.kind === "group" ? "Group" : "Bot" })),
    ...routineNames.map((name) => ({ id: name, label: name, kind: "Routine" })),
    ...["Gmail", "Calendar", "Drive", "Weather", "Markets", "Telegram"].map((name) => ({ id: name, label: name, kind: "App" })),
  ].filter((item) => !mentionQuery || item.label.toLowerCase().includes(mentionQuery)).slice(0, 8);

  useEffect(() => {
    const load = () => {
      void listChats().then((rows) => {
        const mine = rows.filter((chat) => (chat.botId || "saathi") === botId);
        setChats(mine);
        setActiveId(selectedChatId || mine.find((chat) => !chat.archived)?.id || mine[0]?.id || "");
      });
    };
    load();
    window.addEventListener("saathi-chats", load);
    window.addEventListener("saathi-synced", load);
    return () => {
      window.removeEventListener("saathi-chats", load);
      window.removeEventListener("saathi-synced", load);
    };
  }, [botId, selectedChatId]);

  useEffect(() => {
    if (draftPrompt) {
      setInput(draftPrompt);
      onDraftConsumed();
    }
  }, [draftPrompt, onDraftConsumed]);

  useEffect(() => {
    const scroller = endRef.current?.closest(".messages");
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  }, [active?.messages.length, busy]);


  async function refresh(next: ChatThread) {
    await saveChat(next);
    setChats((rows) => [next, ...rows.filter((r) => r.id !== next.id)].sort((a, b) => b.updatedAt - a.updatedAt));
    setActiveId(next.id);
    onChatId?.(next.id);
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
    const remembered = parseRemember(text);
    if (remembered && !images.length) {
      const item = addMemory(remembered, { botId: "" });
      void maybeEmbed(remembered, settings).then((embedding) => embedding && updateMemory(item.id, { embedding }));
      setMemoryChip({ id: item.id, text: item.text, kind: "saved" });
    }
    const forgotten = parseForget(text);
    if (forgotten && !images.length) {
      const removed = forgetMatching(forgotten);
      setMemoryChip(removed[0]
        ? { id: removed[0].id, text: removed.map((row) => row.text).join("; "), kind: "forgot", removed }
        : { id: "", text: "No matching memory", kind: "forgot" });
    }
    const reminder = settings.connectors.notes ? parseReminder(text) : null;
    if (reminder && !images.length) {
      const item = { id: uid("todo"), text: reminder.title, dueAt: reminder.dueAt.toISOString(), done: false, kind: "todo" as const };
      saveTodos([item, ...loadTodos()]);
      await ensureNotifyPermission();
      await scheduleNativeAlarm(item.id, item.text, item.dueAt!);
    }
    let chat = active;
    if (!chat) {
      chat = { id: uid("chat"), title: text.slice(0, 42) || "New chat", createdAt: Date.now(), updatedAt: Date.now(), messages: [], botId };
    }
    const userMsg: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: text,
      createdAt: Date.now(),
      images: pendingShotRef.current ? [pendingShotRef.current, ...images] : images.length ? images : undefined,
      attachments: attachments.length ? attachments : undefined,
      replyTo: replyTo?.id,
    };
    setReplyTo(null);
    const mentions = parseMentions(text);
    const mentionedBots = bots.filter((item) => item.kind !== "group" && text.toLowerCase().includes(`@${item.name.toLowerCase()}`));
    const groupMembers = bot?.kind === "group"
      ? bots.filter((item) => (mentionedBots.length ? mentionedBots.some((row) => row.id === item.id) : bot.memberIds.includes(item.id)))
      : [];
    const leaders = groupMembers.length
      ? groupMembers.map((item) => helperById(item.characterId))
      : mentionedBots.length
        ? [helper, ...mentionedBots.map((item) => helperById(item.characterId)).filter((item) => item.id !== helper.id)]
        : mentions.length
          ? mentions
          : [helper];
    chat = {
      ...chat,
      title: chat.messages.length ? chat.title : text.slice(0, 42) || "New chat",
      updatedAt: Date.now(),
      messages: [...chat.messages, userMsg],
    };
    if (!forced) setInput("");
    pendingShotRef.current = null;
    setImages([]);
    setAttachments([]);
    await refresh(chat);

    if (background && !forced) {
      if (settings.permissions.backgroundBrowser === "never") {
        alert("Background browser is set to Never allow in Permissions.");
        return "";
      }
      if (settings.permissions.backgroundBrowser === "ask" && !confirm("Run this in the background browser on the bot's computer?")) return "";
      if (agentJob && settings.permissions.shellOnRunner === "never") {
        alert("Shell on the runner is set to Never allow in Permissions.");
        return "";
      }
      if (agentJob && settings.permissions.shellOnRunner === "ask" && !confirm("Allow this agent job to use the shell on the runner?")) return "";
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
        const system = `${settings.systemPrompt}\n\n${lead.system}\nThe active assistant for this turn is ${lead.name}. You are chatting as bot ${bot?.name || settings.botName}. ${bot?.description || ""} ${bot?.personaPrompt || ""} ${bot?.memory ? `Bot memory: ${bot.memory}` : ""}\nYou may use every enabled connector. You can save an HTML report with the save_page tool.\n${languageInstruction(detected)}`;
        const promptMessages = handoff
          ? [...history, { id: uid("msg"), role: "user" as const, content: `Continue from the previous helper:\n${handoff}\n\nOriginal request: ${text}`, createdAt: Date.now() }]
          : history;
        const result = await runChat({
          settings: chatSettings,
          messages: promptMessages,
          system,
          forceGuide: forceGuideRef.current || wantsGuide(text, settings.answerStyle || "auto"),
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
        assistant.providerContents = result.providerContents;
        assistant.providerToolCalls = result.providerToolCalls;
        assistant.providerMessages = result.providerMessages;
        assistant.guide = result.guide;
        if (result.guide) assistant.content = result.guide.title;
        const html = extractHtmlPage(assistant.content);
        if (html) {
          const page = await saveHtmlPage(chat.title || "Report", html);
          assistant.pageId = page.id;
        }
        chat = { ...chat, messages: chat.messages.map((m) => (m.id === assistant.id ? assistant : m)), updatedAt: Date.now() };
        await refresh(chat);
        if (settings.chatHistoryRecall) storeChatSummary(chat);
        history = chat.messages;
        handoff = assistant.content;
        lastText = assistant.content;
        if (mentionedBots.length && bot?.kind !== "group") {
          chat = {
            ...chat,
            messages: [...chat.messages, { id: uid("msg"), role: "assistant", content: `Asked ${mentionedBots.map((item) => item.name).join(", ")}`, createdAt: Date.now(), persona: helper.id }],
            updatedAt: Date.now(),
          };
          await refresh(chat);
        }
        setCharacterPresence({ mood: "happy", cue: doneExpression(helper.id), helperId: helper.id });
        if ((settings.autoSpeak || bot?.speakByDefault) && !forced) {
          setSpeakingId(assistant.id);
          setCharacterPresence({ mood: "talk", helperId: helper.id });
          await speakText(assistant.content, { ...chatSettings, voiceLang: bot?.voiceLang || (settings.uiLang === "auto" ? voiceLangFor(detected) : settings.voiceLang) }, lead.id);
          setSpeakingId("");
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setCharacterPresence({ mood: "sad", helperId: leaders[0].id });
      const fail: ChatMessage = { id: uid("msg"), role: "assistant", content: friendlyError(message), errorDetail: message, createdAt: Date.now(), error: true, persona: leaders[0].id };
      chat = { ...chat, messages: [...chat.messages.filter((m) => m.content || m.role === "user"), fail], updatedAt: Date.now() };
      await refresh(chat);
      lastText = message;
    } finally {
      setBusy(false);
      abortRef.current = null;
      forceGuideRef.current = false;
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
    if (settings.permissions.sendDrafts === "never") {
      alert("Sending drafts is set to Never in Permissions.");
      return;
    }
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
          rec.onend = () => undefined;
          rec.onerror = () => setListening(false);
          rec.start();
          return;
        }
      }
      const blob = await recordUntilStop(7000);
      await addLibraryFile(blob, { name: `voice-${Date.now()}.webm`, folder: "Voice", mimeType: blob.type || "audio/webm", source: "voice" });
      const text = await transcribeFallback(blob, settings);
      setInput(text);
      setListening(false);
    } catch (err) {
      setListening(false);
      alert(err instanceof Error ? err.message : String(err));
    }
  }

  async function patchMessage(id: string, partial: Partial<ChatMessage>) {
    if (!active) return;
    await refresh({ ...active, messages: active.messages.map((message) => (message.id === id ? { ...message, ...partial } : message)), updatedAt: Date.now() });
  }

  async function deleteFailed(id: string) {
    if (!active) return;
    await refresh({ ...active, messages: active.messages.filter((message) => message.id !== id), updatedAt: Date.now() });
  }

  async function downloadAttachment(id: string, name: string) {
    const blob = await getLibraryBlob(id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function openPage(id: string) {
    const blob = await getLibraryBlob(id);
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    window.open(url, "_blank", "noopener");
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
      <section className="chat-main">
        <header className="chat-float">
          {phone && (
            <button className="round-btn" onClick={() => onOpenHistory?.()} aria-label="Chat history">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>
            </button>
          )}
          <button className="bot-pill" onClick={() => setSwitcherOpen((open) => !open)} aria-label={t(settings.uiLang, "switchCharacter")}>
            <BotFace
              name={bot?.name || helper.name}
              avatar={bot?.avatar || (bot?.main === false ? "" : settings.botAvatar)}
              characterId={bot?.characterId || helper.id}
              size={32}
              mood={moodFromChat(mood)}
              lite={settings.lite2d}
            />
            <span>{helper.name}</span>
          </button>
          <button className="round-btn" onClick={() => setTalk(true)} aria-label="Talk">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M7.2 3.8c.4-.4 1-.5 1.5-.3l2.1 1c.5.2.8.7.8 1.2v2c0 .4-.2.8-.5 1.1L9.8 10c.8 1.6 2.1 2.9 3.7 3.7l1.2-1.3c.3-.3.7-.5 1.1-.5h2c.5 0 1 .3 1.2.8l1 2.1c.2.5.1 1.1-.3 1.5l-1.3 1.3c-.4.4-1 .6-1.6.5C10.6 17.3 6.7 13.4 5.9 7.2c-.1-.6.1-1.2.5-1.6L7.2 3.8z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/></svg>
          </button>
        </header>
        {switcherOpen && (
          <div className="char-switcher settings-card" role="listbox" aria-label={t(settings.uiLang, "switchCharacter")}>
            {onOpenDetails && <button type="button" onClick={() => { setSwitcherOpen(false); onOpenDetails(); }}>Profile</button>}
            {HELPERS.map((item) => (
              <button key={item.id} type="button" className={item.id === helper.id ? "on" : ""} onClick={() => {
                onSettings({ ...settings, activeHelper: item.id });
                setSwitcherOpen(false);
              }}>
                <Avatar helper={item} size={40} />
              </button>
            ))}
          </div>
        )}
        {memoryChip && (
          <div className="memory-chip">
            <span>{memoryChip.kind === "forgot" ? "Removed from memory" : "Saved to memory"}</span>
            <button onClick={() => {
              if (memoryChip.kind !== "saved") return;
              const next = prompt("Edit memory", memoryChip.text);
              if (next && memoryChip.id) updateMemory(memoryChip.id, { text: next });
              setMemoryChip(null);
            }}>{memoryChip.text}</button>
            <button onClick={() => {
              if (memoryChip.kind === "forgot") restoreMemories(memoryChip.removed || []);
              else if (memoryChip.id) deleteMemory(memoryChip.id);
              setMemoryChip(null);
            }}>Undo</button>
          </div>
        )}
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
            <div className="home-hero">
              <div className="mascot-halo">
                <p className="speech-bubble">{t(settings.uiLang, "mascotReady")}</p>
                <Avatar helper={helper} size={160} mood={listening ? "listen" : "wave"} expression={listening ? undefined : greetExpression(helper.id)} lite={settings.lite2d} />
              </div>
              <h1 className="hello-line">{t(settings.uiLang, "helloToday", { name: settings.displayName })}</h1>
            </div>
          )}
          {active?.messages.map((message, index) => {
            const previous = active.messages[index - 1];
            const showStamp = !previous || message.createdAt - previous.createdAt > 8 * 60 * 1000;
            const activity = activityNote(message);
            return (
              <div key={message.id} className="msg-block">
                {showStamp && <p className="chat-stamp">{stampLabel(message.createdAt)}</p>}
                {activity ? (
                  <p className="activity-row"><ActivityIcon />{activity}</p>
                ) : message.content || message.images?.length || message.attachments?.length || message.pendingDraft || (busy && message.role === "assistant") ? (
                  <article
                    className={`bubble ${message.role} ${message.error ? "error" : ""}`}
                    onClick={() => setOpenMessage((id) => (id === message.id ? "" : message.id))}
                  >
                    {message.images?.map((img) => (
                      <img key={img.dataUrl.slice(0, 40)} src={img.dataUrl} alt={img.name || "attachment"} className="attach" />
                    ))}
                    {message.attachments?.map((file) => (
                      <span key={file.libraryId || file.name} className="attach-chip">{file.name}</span>
                    ))}
                    {message.replyTo && <p className="muted">Reply</p>}
                    {message.guide ? (
                      <GuideCard
                        guide={message.guide}
                        settings={settings}
                        onChange={(guide) => void patchMessage(message.id, { guide })}
                        onStuck={(note, image) => {
                          if (image) pendingShotRef.current = { mimeType: "image/png", dataUrl: image, name: "stuck.png" };
                          void send(`I'm stuck on step ${message.guide!.index + 1} of "${message.guide!.title}". ${note} Please adapt the next steps.`);
                        }}
                      />
                    ) : message.role === "assistant" ? <Markdown text={message.content || (busy ? "…" : "")} /> : <p>{message.content}</p>}
                    {message.error && message.errorDetail && (
                      <details className="error-details">
                        <summary>Details</summary>
                        <pre>{message.errorDetail}</pre>
                      </details>
                    )}
                    {message.error && (
                      <button className="primary" onClick={() => {
                        const previous = [...(active?.messages || [])].reverse().find((item) => item.role === "user");
                        if (previous) void send(previous.content);
                      }}>Retry</button>
                    )}
                    {message.reactions?.length ? <p>{message.reactions.join(" ")}</p> : null}
                    {openMessage === message.id && (
                      <div className="msg-actions">
                        <button onClick={() => void patchMessage(message.id, { reactions: [...(message.reactions || []), "👍"] })}>React</button>
                        <button onClick={() => setReplyTo(message)}>Reply</button>
                        <button onClick={() => void navigator.clipboard.writeText(message.content)}>Copy</button>
                        <button onClick={() => void navigator.clipboard.writeText(`${location.href.split("#")[0]}#/chat/${activeId}/${message.id}`)}>Copy link</button>
                        {message.role === "assistant" && (
                          <button onClick={() => void playMessage(message)}>{speakingId === message.id ? "Stop" : "Play"}</button>
                        )}
                        {message.role === "assistant" && !message.guide && (
                          <button onClick={() => {
                            const previous = [...(active?.messages || [])].reverse().find((item) => item.role === "user");
                            forceGuideRef.current = true;
                            if (previous) void send(`Make it step by step. ${previous.content}`);
                          }}>Make it step by step</button>
                        )}
                        {message.attachments?.map((file) => (
                          <button key={file.libraryId || file.name} onClick={() => file.libraryId && void downloadAttachment(file.libraryId, file.name)}>Download</button>
                        ))}
                        {message.pageId && <button onClick={() => void openPage(message.pageId!)}>Open page</button>}
                        {message.error && <button onClick={() => void deleteFailed(message.id)}>Delete</button>}
                      </div>
                    )}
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
                ) : null}
                {message.tools?.map((tool) => (
                  <p key={tool.name + tool.result.slice(0, 12)} className="activity-row"><ActivityIcon />{activityLabel(tool.name)}</p>
                ))}
              </div>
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
          {replyTo && <p className="muted">Replying to: {replyTo.content.slice(0, 80)} <button type="button" onClick={() => setReplyTo(null)}>Cancel</button></p>}
          {plusOpen && (
            <div className="plus-menu settings-card">
              <button type="button" className="settings-row" onClick={() => { fileRef.current?.click(); setPlusOpen(false); }}>Attach</button>
              <a className="settings-row" href="#/library">Library</a>
              <label className="settings-row">Language
                <select value={settings.voiceLang} onChange={(e) => onSettings({ ...settings, voiceLang: e.target.value as AppSettings["voiceLang"] })}>
                  <option value="en-IN">English (India)</option>
                  <option value="hi-IN">Hindi</option>
                  <option value="gu-IN">Gujarati</option>
                </select>
              </label>
              <label className="settings-row">
                <span>{t(settings.uiLang, "background")}</span>
                <input type="checkbox" checked={background} onChange={(e) => setBackground(e.target.checked)} />
              </label>
              {background && (
                <label className="settings-row">
                  <span>{t(settings.uiLang, "agentJob")}</span>
                  <input type="checkbox" checked={agentJob} onChange={(e) => setAgentJob(e.target.checked)} />
                </label>
              )}
              <button type="button" className="settings-row" onClick={() => {
                if (!active) return;
                const skills = loadSkillCache();
                const name = active.title || "Chat skill";
                saveSkillCache([{
                  slug: slugify(name),
                  name,
                  description: "Saved from a Saathi chat.",
                  enabled: true,
                  files: [],
                  body: active.messages.map((message) => `${message.role}: ${message.content}`).join("\n\n").slice(0, 4000),
                }, ...skills.filter((skill) => skill.slug !== slugify(name))]);
                setPlusOpen(false);
              }}>Save this chat as a skill</button>
              {active && (
                <label className="settings-row">
                  <span>Don't remember this chat</span>
                  <input
                    type="checkbox"
                    checked={Boolean(active.dontRemember)}
                    onChange={(e) => void refresh({ ...active, dontRemember: e.target.checked, updatedAt: Date.now() }).then(() => storeChatSummary({ ...active, dontRemember: e.target.checked }))}
                  />
                </label>
              )}
            </div>
          )}
          {mentionOpen && mentionItems.length > 0 && (
            <div className="mention-menu settings-card">
              {mentionItems.map((item) => (
                <button key={item.kind + item.id} type="button" className="settings-row" onClick={() => {
                  setInput((prev) => prev.replace(/@([^\s@]*)$/, `@${item.label} `));
                  setMentionOpen(false);
                }}>
                  <span>{item.label}</span>
                  <span className="row-value">{item.kind}</span>
                </button>
              ))}
            </div>
          )}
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
                void send();
              }}
            />
          ) : (
          <div className="composer-pill">
            <input ref={fileRef} type="file" accept="image/*,.pdf,.txt,.md,.json,.csv,audio/*" hidden onChange={(e) => e.target.files?.[0] && onPickFile(e.target.files[0])} />
            <button className="round-btn plus-in" type="button" onClick={() => setPlusOpen((v) => !v)} aria-label="Attach">+</button>
            <textarea
              value={input}
              spellCheck={settings.spellCheck}
              onChange={(e) => {
                setInput(e.target.value);
                setMentionOpen(/@([^\s@]*)$/.test(e.target.value));
              }}
              placeholder="Ask Saathi"
              rows={1}
              onKeyDown={(e) => {
                if (settings.sendWithCtrlEnter) {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                    e.preventDefault();
                    void send();
                  }
                  return;
                }
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send();
                }
              }}
            />
            {busy ? (
              <button className="round-btn" type="button" onClick={() => abortRef.current?.abort()} aria-label="Stop">■</button>
            ) : input.trim() || images.length || attachments.length ? (
              <button className="round-btn send-in" type="submit" aria-label="Send">↑</button>
            ) : (
              <button className={`round-btn ${listening ? "on" : ""}`} type="button" onClick={() => void toggleMic()} aria-label="Mic">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.8"/><path d="M6 11a6 6 0 0 0 12 0M12 17v4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg>
              </button>
            )}
          </div>
          )}
          <div className="suggest-chips">
            {([
              ["chipBrief", "promptBrief"],
              ["chipParcel", "promptParcel"],
              ["chipBills", "promptBills"],
              ["chipNotes", "promptNotes"],
            ] as const).map(([label, prompt]) => (
              <button key={label} type="button" onClick={() => {
                if (listening) {
                  recRef.current?.stop();
                  setListening(false);
                }
                void send(t(settings.uiLang, prompt));
              }}>{t(settings.uiLang, label)}</button>
            ))}
          </div>
        </form>
      </section>
      {talk && <TalkMode settings={settings} onClose={() => { setTalk(false); stopSpeaking(); }} onAsk={(text) => send(text)} />}
    </div>
  );
}

function stampLabel(ms: number): string {
  const time = new Date(ms).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" });
  const day = new Date(ms).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const yesterdayDate = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  if (day === today) return `Today ${time}`;
  if (day === yesterdayDate) return `Yesterday ${time}`;
  return `${new Date(ms).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })} ${time}`;
}

function ActivityIcon() {
  return (
    <svg className="activity-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 6.5h14v9H9l-4 3v-12z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
    </svg>
  );
}

function activityLabel(tool: string): string {
  const name = tool.toLowerCase();
  if (name.includes("notify") || name.includes("message")) return "Messaged Saathi";
  if (name.includes("gmail") || name.includes("mail")) return "Checked Gmail";
  if (name.includes("calendar")) return "Checked Calendar";
  if (name.includes("drive")) return "Checked Drive";
  if (name.includes("weather")) return "Checked weather";
  if (name.includes("search") || name.includes("web")) return "Searched the web";
  if (name.includes("job") || name.includes("dispatch")) return "Started background job";
  return tool.replaceAll("_", " ");
}

function activityNote(message: ChatMessage): string {
  if (message.role !== "assistant") return "";
  if (/queued a background/i.test(message.content)) return "Started background job";
  return "";
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
