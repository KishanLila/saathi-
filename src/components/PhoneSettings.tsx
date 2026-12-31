import { useState } from "react";
import { loadProfile } from "../lib/profile";
import type { AppSettings } from "../types";

function accountName(settings: AppSettings): string {
  const fromAbout = loadProfile().fields.find((field) => field.key === "Name")?.value.trim();
  return fromAbout || settings.displayName;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  return (parts[0] || "Sa").slice(0, 2).toUpperCase();
}

function themeLabel(theme: AppSettings["theme"]): string {
  if (theme === "system") return "System";
  if (theme === "dark") return "Dark";
  if (theme === "light") return "Light";
  if (theme === "pastel") return "Pastel";
  return theme;
}

function languageLabel(lang: AppSettings["uiLang"]): string {
  if (lang === "auto") return "System";
  if (lang === "hi") return "हिन्दी";
  if (lang === "gu") return "ગુજરાતી";
  return "English";
}

export function PhoneSettings({
  settings,
  usagePercent,
  onClose,
  onOpen,
  onToggle,
  onPatch,
}: {
  settings: AppSettings;
  usagePercent: number;
  onClose: () => void;
  onOpen: (id: string) => void;
  onToggle: (key: "notificationsOn" | "haptics" | "dataSharing" | "appLock" | "lite2d" | "characterStay" | "helpersEnabled") => void;
  onPatch?: (partial: Partial<AppSettings>) => void;
}) {
  const [sheet, setSheet] = useState<"sharing" | "passkeys" | "">("");
  const name = accountName(settings);
  return (
    <div className="phone-sheet">
      <button className="round-btn sheet-close" onClick={onClose} aria-label="Close">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg>
      </button>
      <button className="settings-card promo-card" onClick={() => onOpen("keys")}>
        <span className="promo-icon">✦</span>
        <span>
          <strong>Set up AI keys</strong>
          <em>Keep Saathi working with a free Gemini or Groq key</em>
        </span>
        <span className="chevron">›</span>
      </button>
      <div className="settings-card">
        <button className="settings-row account-row" onClick={() => onOpen("account")}>
          <span className="initials">{initials(name)}</span>
          <span>
            <strong>{name}</strong>
            <em>{settings.githubOwner || "Add your GitHub username"}</em>
          </span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("usage")}>
          <span>Usage</span>
          <span className="row-value">{usagePercent}%</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("account")}>
          <span>Manage account</span>
          <span className="chevron">›</span>
        </button>
      </div>
      <p className="settings-kicker">General</p>
      <div className="settings-card">
        <div className="settings-row">
          <span>Notifications</span>
          <button className={`pill-switch ${settings.notificationsOn ? "on" : ""}`} aria-label="Notifications" onClick={() => onToggle("notificationsOn")} />
        </div>
        <button className="settings-row" onClick={() => onOpen("appearance")}>
          <span>Appearance</span>
          <span className="row-value">{themeLabel(settings.theme)}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("language")}>
          <span>Language</span>
          <span className="row-value">{languageLabel(settings.uiLang)}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("answers")}>
          <span>Answer style</span>
          <span className="row-value">{settings.answerStyle === "step" ? "Always step by step" : settings.answerStyle === "normal" ? "Normal" : "Auto"}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("permissions")}>
          <span>Floating helper</span>
          <span className="row-value">{settings.overlayEnabled ? "On" : "Off"}</span>
          <span className="chevron">›</span>
        </button>
        <div className="settings-row">
          <span>Haptics</span>
          <button className={`pill-switch ${settings.haptics ? "on" : ""}`} aria-label="Haptics" onClick={() => onToggle("haptics")} />
        </div>
        <div className="settings-row">
          <span>Roaming character</span>
          <button className={`pill-switch ${settings.helpersEnabled ? "on" : ""}`} aria-label="Roaming character" onClick={() => onToggle("helpersEnabled")} />
        </div>
        <div className="settings-row">
          <span>Stay still</span>
          <button className={`pill-switch ${settings.characterStay ? "on" : ""}`} aria-label="Stay still" onClick={() => onToggle("characterStay")} />
        </div>
        <label className="settings-row">Character size
          <input type="range" min="40" max="96" step="2" value={settings.characterSize} onChange={(e) => onPatch?.({ characterSize: Number(e.target.value) })} />
        </label>
        <button className="settings-row" onClick={() => setSheet("sharing")}>
          <span>Data sharing</span>
          <span className="row-value">{settings.dataSharing ? "On" : "Off"}</span>
          <span className="chevron">›</span>
        </button>
      </div>
      <p className="settings-kicker">Apps</p>
      <div className="settings-card">
        <button className="settings-row" onClick={() => onOpen("plugins")}>
          <span>
            <strong>Connect apps</strong>
            <em>Search plugins</em>
          </span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("texting")}>
          <span>
            <strong>Texting</strong>
            <em>Message your main bot from anywhere</em>
          </span>
          <span className="chevron">›</span>
        </button>
      </div>
      <p className="settings-kicker">Bot</p>
      <div className="settings-card">
        <button className="settings-row" onClick={() => onOpen("permissions")}>
          <span>
            <strong>Permissions</strong>
            <em>Overlay, microphone, camera, and alarms</em>
          </span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("timezone")}>
          <span>Time zone</span>
          <span className="row-value">{settings.timezone || "Asia/Kolkata"}</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("devices")}>
          <span>Manage devices</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("memory")}>
          <span>Import memory</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("vault")}>
          <span>
            <strong>Vault</strong>
            <em>Logins, cards and contact info Saathi can use</em>
          </span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => setSheet("passkeys")}>
          <span>
            <strong>Passkeys</strong>
            <em>Approve with your fingerprint, face, or screen lock</em>
          </span>
          <span className="row-value">{settings.appLock ? "On" : "Off"}</span>
          <span className="chevron">›</span>
        </button>
      </div>
      <p className="settings-kicker">Computer</p>
      <div className="settings-card">
        <button className="settings-row" onClick={() => onOpen("computer")}>
          <span>Bot's computer</span>
          <span className="chevron">›</span>
        </button>
        <button className="settings-row" onClick={() => onOpen("characters")}>
          <span>Characters</span>
          <span className="row-value">{settings.activeHelper}</span>
          <span className="chevron">›</span>
        </button>
      </div>
      {sheet && (
        <div className="gb-dialog-backdrop" onClick={() => setSheet("")}>
          <div className="card edit-sheet" onClick={(e) => e.stopPropagation()}>
            {sheet === "sharing" ? (
              <>
                <strong>Data sharing</strong>
                <p className="muted">Saathi keeps chats and keys on this device. Turn this on only if you want optional usage counts included in encrypted sync.</p>
                <div className="settings-row">
                  <span>Share usage counts</span>
                  <button className={`pill-switch ${settings.dataSharing ? "on" : ""}`} aria-label="Data sharing" onClick={() => onToggle("dataSharing")} />
                </div>
              </>
            ) : (
              <>
                <strong>Passkeys</strong>
                <p className="muted">Lock Saathi on this device and approve with your fingerprint, face, or screen lock.</p>
                <div className="settings-row">
                  <span>Biometric app lock</span>
                  <button className={`pill-switch ${settings.appLock ? "on" : ""}`} aria-label="Biometric app lock" onClick={() => onToggle("appLock")} />
                </div>
              </>
            )}
            <button onClick={() => setSheet("")}>Close</button>
          </div>
        </div>
      )}
    </div>
  );
}
