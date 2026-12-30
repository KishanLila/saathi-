import { useEffect, useMemo, useState } from "react";
import { duplicateBot, exportBotPayload, type SaathiBot } from "../lib/bots";
import { loadJobs, loadRoutines } from "../lib/github";
import { loadLibraryIndex } from "../lib/library";
import { loadSkillCache } from "../lib/skills";
import { GEMINI_MODELS, GROQ_MODELS, WEBLLM_MODELS, XAI_MODELS } from "../lib/models";
import { HELPERS, helperById } from "../mascots/cast";
import { CHARACTER_EXPRESSIONS } from "../mascots/expressions";
import { Avatar } from "../mascots/Avatar";
import type { AppSettings, ProviderId } from "../types";
import { BotFace } from "../mascots/Avatar";
import { MemoryView } from "./MemoryView";

function modelsFor(provider: ProviderId | "") {
  if (provider === "gemini") return GEMINI_MODELS;
  if (provider === "groq") return GROQ_MODELS;
  if (provider === "xai") return XAI_MODELS;
  if (provider === "local") return WEBLLM_MODELS;
  return [];
}

export function BotProfile({
  bot,
  settings,
  phone,
  onBack,
  onBot,
  onDuplicate,
  onHide,
  onDelete,
  onOpen,
}: {
  bot: SaathiBot;
  settings: AppSettings;
  phone?: boolean;
  onBack?: () => void;
  onBot: (next: SaathiBot) => void;
  onDuplicate: (bot: SaathiBot) => void;
  onHide: () => void;
  onDelete: () => void;
  onOpen: (row: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [more, setMore] = useState(false);
  const [share, setShare] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [jobsWorking, setJobsWorking] = useState(0);
  const [computer, setComputer] = useState("Idle");
  const [routinesOn, setRoutinesOn] = useState(0);
  const libraryCount = loadLibraryIndex().length;
  const skills = loadSkillCache().filter((skill) => skill.enabled);
  const skillLabel = bot.skillSlugs.length ? String(bot.skillSlugs.length) : skills.length ? String(skills.length) : "None";
  const payload = useMemo(() => exportBotPayload(bot), [bot]);
  const qr = `https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=${encodeURIComponent(payload.slice(0, 800))}`;

  useEffect(() => {
    if (!settings.githubOwner || !settings.githubRepo || !settings.githubToken) return;
    void loadJobs(settings).then((file) => {
      const working = (file.jobs || []).filter((job) => job.status === "queued" || job.status === "running").length;
      setJobsWorking(working);
      setComputer(working ? "Busy" : "Idle");
    }).catch(() => {});
    void loadRoutines(settings).then((file) => {
      setRoutinesOn((file.routines || []).filter((routine) => routine.enabled).length);
    }).catch(() => {});
  }, [settings]);

  function downloadBot() {
    const blob = new Blob([payload], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${bot.name.replace(/\s+/g, "-").toLowerCase() || "bot"}.json`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className={`bot-profile ${phone ? "phone-sheet" : "desktop-profile"}`}>
      {phone && (
        <header className="profile-top">
          <button className="round-btn" onClick={onBack} aria-label="Back">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15 5 8 12l7 7" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </button>
          <div className="profile-top-actions">
            <button className="round-btn" onClick={() => setShare(true)} aria-label="Share bot">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 4v10M8 8l4-4 4 4M6 14v4a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-4" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            <button className="round-btn" onClick={() => setMore((v) => !v)} aria-label="More">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="6" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="18" cy="12" r="1.6"/></svg>
            </button>
          </div>
        </header>
      )}
      {!phone && (
        <div className="profile-top desktop-profile-actions">
          <button className="round-btn" onClick={() => setShare(true)} aria-label="Share bot">⤴</button>
          <button className="round-btn" onClick={() => setMore((v) => !v)} aria-label="More">···</button>
        </div>
      )}
      {more && (
        <div className="settings-card more-card">
          <button className="settings-row" onClick={() => { setMore(false); setEditing(true); }}>Rename</button>
          <button className="settings-row" onClick={() => { setMore(false); onHide(); }}>Hide</button>
          <button className="settings-row" onClick={() => { setMore(false); onDuplicate(duplicateBot(bot)); }}>Duplicate</button>
          {!bot.main && <button className="settings-row danger-row" onClick={() => { if (!confirm(`Delete “${bot.name}”?`)) return; setMore(false); onDelete(); }}>Delete</button>}
        </div>
      )}
      <div className="profile-hero">
        <BotFace name={bot.name} avatar={bot.avatar} characterId={bot.characterId} size={96} />
        <h1>{bot.name}</h1>
        <button className="edit-pill" onClick={() => setEditing(true)}>Edit</button>
      </div>
      <div className="expression-row" aria-label={`${helperById(bot.characterId).name} expressions`}>
        {CHARACTER_EXPRESSIONS[helperById(bot.characterId).id].map((item) => (
          <button key={item.id} type="button">
            <Avatar helper={helperById(bot.characterId)} size={64} expression={item.id} />
            <span>{item.label}</span>
          </button>
        ))}
      </div>
      <div className="settings-card">
        <button className="settings-row icon-row" onClick={() => onOpen("jobs")}>
          <span className="row-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="m8 8-4 4 4 4M16 8l4 4-4 4" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/></svg></span>
          <span>Background jobs</span>
          <span className="row-value">{jobsWorking ? `${jobsWorking} working` : "0 working"}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row icon-row" onClick={() => onOpen("library")}>
          <span className="row-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 8h6l2 2h8v9H4V8z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg></span>
          <span>Library</span>
          <span className="row-value">{libraryCount || ""}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row icon-row" onClick={() => onOpen("computer")}>
          <span className="row-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.8"/><path d="M8 19h8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg></span>
          <span>Computer</span>
          <span className="row-value">{computer}</span>
          <span className="chevron">›</span>
        </button>
      </div>
      <p className="settings-kicker">Configure bot</p>
      <div className="settings-card">
        <button className="settings-row icon-row" onClick={() => onOpen("telegram")}>
          <span className="row-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M21 4 10 14M21 4l-7 16-3-7-7-3 17-6z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg></span>
          <span>Add to Telegram</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row icon-row" onClick={() => onOpen("routines")}>
          <span className="row-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.8"/><path d="M12 8v4.5l3 1.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/></svg></span>
          <span>Routines</span>
          <span className="row-value">{routinesOn} on</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row icon-row" onClick={() => onOpen("skills")}>
          <span className="row-icon"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5.5h6.5A2.5 2.5 0 0 1 14 8v11H7.5A2.5 2.5 0 0 0 5 21.5V5.5zM19 5.5h-6.5A2.5 2.5 0 0 0 10 8v11h6.5A2.5 2.5 0 0 1 19 21.5V5.5z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round"/></svg></span>
          <span>Skills</span>
          <span className="row-value">{skillLabel}</span>
          <span className="chevron">›</span>
        </button>
      </div>
      <div className="settings-card">
        <div className="settings-row">
          <span>Interactive by default</span>
          <button
            className={`pill-switch ${bot.speakByDefault ? "on" : ""}`}
            aria-label="Interactive by default"
            onClick={() => onBot({ ...bot, speakByDefault: !bot.speakByDefault })}
          />
        </div>
      </div>
      <p className="settings-help">This bot can speak each reply aloud without waiting for Talk.</p>
      <div className="settings-card">
        <div className="settings-row">
          <span>Notifications</span>
          <button
            className={`pill-switch blue ${bot.notificationsOn ? "on" : ""}`}
            aria-label="Notifications"
            onClick={() => onBot({ ...bot, notificationsOn: !bot.notificationsOn })}
          />
        </div>
        <button className="settings-row" onClick={() => setMemoryOpen((v) => !v)}>
          <span>Memory</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => setEditing(true)}>
          <span>Characters</span>
          <span className="row-value">{HELPERS.find((helper) => helper.id === bot.characterId)?.name}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => setEditing(true)}>
          <span>Language</span>
          <span className="row-value">{bot.voiceLang || "System"}</span>
          <span className="chevron">›</span>
        </button>
      </div>
      {memoryOpen && (
        <div className="settings-card memory-card">
          <MemoryView botId={bot.id} />
        </div>
      )}
      {!bot.main && (
        <button className="delete-bot" onClick={() => { if (confirm(`Delete “${bot.name}”?`)) onDelete(); }}>Delete bot</button>
      )}
      {editing && (
        <div className="gb-dialog-backdrop" onClick={() => setEditing(false)}>
          <div className="card edit-sheet" onClick={(e) => e.stopPropagation()}>
            <strong>Edit bot</strong>
            <label>Name<input value={bot.name} onChange={(e) => onBot({ ...bot, name: e.target.value })} /></label>
            <label className="file-btn">Avatar / photo
              <input type="file" accept="image/*" hidden onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const reader = new FileReader();
                reader.onload = () => onBot({ ...bot, avatar: String(reader.result) });
                reader.readAsDataURL(file);
              }} />
            </label>
            <label>Character
              <select value={bot.characterId} onChange={(e) => onBot({ ...bot, characterId: e.target.value as SaathiBot["characterId"] })}>
                {HELPERS.map((helper) => <option key={helper.id} value={helper.id}>{helper.name}</option>)}
              </select>
            </label>
            <label>Description<textarea rows={2} value={bot.description} onChange={(e) => onBot({ ...bot, description: e.target.value })} /></label>
            <label>Persona prompt<textarea rows={3} value={bot.personaPrompt} onChange={(e) => onBot({ ...bot, personaPrompt: e.target.value })} /></label>
            <label>Default AI provider
              <select value={bot.provider} onChange={(e) => onBot({ ...bot, provider: e.target.value as SaathiBot["provider"], model: "" })}>
                <option value="">Use app default</option>
                <option value="gemini">Google Gemini</option>
                <option value="groq">Groq</option>
                <option value="xai">Paid cloud API</option>
                <option value="local">Local AI</option>
                <option value="demo">Demo</option>
              </select>
            </label>
            {bot.provider && bot.provider !== "demo" && (
              <label>Model
                <select value={bot.model} onChange={(e) => onBot({ ...bot, model: e.target.value })}>
                  <option value="">Provider default</option>
                  {modelsFor(bot.provider).map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
                </select>
              </label>
            )}
            <label>Voice
              <select value={bot.voiceLang} onChange={(e) => onBot({ ...bot, voiceLang: e.target.value as SaathiBot["voiceLang"] })}>
                <option value="">System</option>
                <option value="en-IN">English (India)</option>
                <option value="hi-IN">Hindi</option>
                <option value="gu-IN">Gujarati</option>
              </select>
            </label>
            <button className="primary" onClick={() => setEditing(false)}>Done</button>
          </div>
        </div>
      )}
      {share && (
        <div className="gb-dialog-backdrop" onClick={() => setShare(false)}>
          <div className="card edit-sheet" onClick={(e) => e.stopPropagation()}>
            <strong>Share {bot.name}</strong>
            <p className="muted">Export this bot as a file or scan the QR. Keys and tokens are not included.</p>
            <img src={qr} alt="Bot share QR" width={180} height={180} />
            <button className="primary" onClick={downloadBot}>Download bot file</button>
            <button onClick={() => void navigator.clipboard.writeText(payload)}>Copy bot file</button>
            <button onClick={() => setShare(false)}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
